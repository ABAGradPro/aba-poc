// =============================================================================
// versions.service.ts - saving and restoring versions of a project.
// Every change (build, prompt edit, drag, nudge, restore) ends here: the HTML
// is cleaned, the folder is committed to git, and a Version row is saved.
// The database keeps the newest three versions; git keeps every commit.
// =============================================================================
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { access, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { simpleGit } from 'simple-git';
import type { Version } from '../generated/prisma/client.js';
import { pruneStock } from '../images/image-files.js';
import { DatabaseService } from '../database/database.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { hostPath } from '../projects/project-folders.js';
import { OVERRIDES, cleanHtml } from './clean-html.js';

/** A version as the GUI sees it. */
export interface VersionInfo {
  id: string;
  number: number; // 1 for the first version of the project, 2 for the next, ...
  kind: string;
  summary: string;
  commitSha: string;
  createdAt: Date;
}

// Cuts a commit message to `max` characters.
const short = (s: string, max = 72) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

/** How many Version rows each project keeps (guide, Step 10). Git keeps every commit. */
export const KEEP_VERSIONS = 3;

@Injectable()
export class VersionsService {
  private readonly logger = new Logger(VersionsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly projects: ProjectsService,
  ) {}

  /** True if the file exists. */
  private exists(file: string): Promise<boolean> {
    return access(file).then(
      () => true,
      () => false,
    );
  }

  // ----- Save a new version -----

  /**
   * After a successful generation: clean index.html, make sure aba-overrides.css exists,
   * commit "generate: <prompt>" and save a Version row.
   * Returns null when there is no index.html (nothing to save).
   */
  async saveGeneration(projectId: string, folder: string, prompt: string): Promise<VersionInfo | null> {
    const dir = hostPath(folder);
    const index = path.join(dir, 'index.html');
    if (!(await this.exists(index))) return null;

    const removed = await pruneStock(dir);
    if (removed.length) this.logger.log(`Project ${projectId}: removed ${removed.length} unused stock photo(s)`);
    const summary = `generate: ${short(prompt.trim().replace(/\s+/g, ' '))}`;
    return this.commitChange(projectId, folder, 'generate', summary);
  }

  /**
   * The same final step for every change (build, prompt edit, move, offset): clean index.html
   * (ids, overrides linked last), make sure aba-overrides.css exists, commit and save a Version.
   */
  async commitChange(projectId: string, folder: string, kind: string, summary: string): Promise<VersionInfo> {
    // 1. Clean the HTML (add missing element ids, link the overrides CSS last).
    const dir = hostPath(folder);
    const index = path.join(dir, 'index.html');
    if (await this.exists(index)) {
      const before = await readFile(index, 'utf8');
      const { html, addedIds } = cleanHtml(before);
      if (html !== before) await writeFile(index, html);
      if (addedIds) this.logger.log(`Project ${projectId}: added ${addedIds} missing data-aba-id(s)`);
    }

    // 2. Make sure the overrides CSS file exists.
    const overrides = path.join(dir, OVERRIDES);
    if (!(await this.exists(overrides))) {
      await writeFile(overrides, '/* ABA overrides: written by drag-and-drop edits */\n');
    }

    // 3. Commit every file in the project folder.
    const git = simpleGit(dir);
    await git.add(['-A']);
    await git.commit(summary, [], { '--allow-empty': null });
    const commitSha = (await git.revparse(['HEAD'])).trim();

    // 4. In one database transaction: next number, save the row, then trim this project's rows to the newest three.
    const version = await this.database.$transaction(async (tx) => {
      const last = await tx.version.findFirst({ where: { projectId }, orderBy: { number: 'desc' } });
      const created = await tx.version.create({
        data: { projectId, commitSha, kind, summary, number: (last?.number ?? 0) + 1 },
      });
      const keep = await tx.version.findMany({
        where: { projectId },
        orderBy: { number: 'desc' },
        take: KEEP_VERSIONS,
        select: { id: true },
      });
      await tx.version.deleteMany({ where: { projectId, id: { notIn: keep.map((k) => k.id) } } });
      return created;
    });
    return this.pick(version);
  }

  // ----- Restore (undo) -----

  /**
   * Go back to one of the newest three versions (guide, Step 10): restore every file from
   * that commit, then commit "restore: <sha>" as a new version, so the restore can be undone too.
   * The caller checks ownership and that no build is running.
   */
  async restore(projectId: string, folder: string, versionId: string): Promise<VersionInfo> {
    const shown = await this.database.version.findMany({
      where: { projectId },
      orderBy: { number: 'desc' },
      take: KEEP_VERSIONS,
    });
    const target = shown.find((v) => v.id === versionId);
    if (!target) throw new NotFoundException('That version is not one of the last three.');
    const git = simpleGit(hostPath(folder));
    await git.raw(['restore', `--source=${target.commitSha}`, '--staged', '--worktree', '--', '.']);
    const sha = target.commitSha.slice(0, 7);
    return this.commitChange(projectId, folder, 'restore', `restore: ${sha} (version ${target.number})`);
  }

  // ----- List -----

  /** The owner's newest three versions, newest first. */
  async list(userId: string, projectId: string): Promise<VersionInfo[]> {
    const project = await this.projects.getOwned(userId, projectId);
    const rows = await this.database.version.findMany({
      where: { projectId: project.id },
      orderBy: { number: 'desc' },
      take: KEEP_VERSIONS,
    });
    return rows.map((v) => this.pick(v));
  }

  /** Copies only the fields the GUI needs from a database row. */
  private pick(v: Version): VersionInfo {
    return {
      id: v.id,
      number: v.number,
      kind: v.kind,
      summary: v.summary,
      commitSha: v.commitSha,
      createdAt: v.createdAt,
    };
  }
}
