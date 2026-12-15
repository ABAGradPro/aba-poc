// =============================================================================
// edits.service.ts - applies drag-and-drop changes and restores.
// Moves and nudges are done by the API itself (no AI), then saved as a new
// version. Changes to the same project wait in line so they never overlap.
// =============================================================================
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ProjectsService } from '../projects/projects.service.js';
import { hostPath } from '../projects/project-folders.js';
import { OVERRIDES } from '../versions/clean-html.js';
import { VersionsService, type VersionInfo } from '../versions/versions.service.js';
import { isUuid } from '../projects/project-folders.js';
import { applyOffset, EditError, moveElement } from './edit-html.js';

/** Drag-and-drop edits (guide, Step 9): no model call, just a precise change and a commit. */
@Injectable()
export class EditsService {
  /** One change at a time per project, so two quick drags cannot interleave their commits. */
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly projects: ProjectsService,
    private readonly versions: VersionsService,
  ) {}

  // ----- The three changes -----

  /** Drag: move one element in index.html and commit "move: <id>". */
  move(userId: string, projectId: string, id: string, parentId: string | null, beforeId: string | null) {
    return this.change(userId, projectId, async (dir) => {
      const index = path.join(dir, 'index.html');
      const html = await this.read(index);
      await writeFile(index, moveElement(html, id, parentId, beforeId));
      return { kind: 'move', summary: `move: ${id}` };
    });
  }

  /** Alt-drag: write or update the one rule for this element in aba-overrides.css; commit "offset: <id>". */
  offset(userId: string, projectId: string, id: string, dx: number, dy: number) {
    return this.change(userId, projectId, async (dir) => {
      await this.read(path.join(dir, 'index.html'));
      const file = path.join(dir, OVERRIDES);
      const css = await readFile(file, 'utf8').catch(() => '/* ABA overrides: written by drag-and-drop edits */\n');
      await writeFile(file, applyOffset(css, id, dx, dy).css);
      return { kind: 'offset', summary: `offset: ${id}` };
    });
  }

  /** Restore one of the newest three versions (Step 10), with the same safety as other changes. */
  async restore(userId: string, projectId: string, versionId: string): Promise<VersionInfo> {
    if (!isUuid(versionId)) throw new NotFoundException('Version not found');
    const project = await this.projects.getOwned(userId, projectId);
    return this.locked(project.id, async () => {
      await this.projects.assertIdle(project.id, 'restored');
      return this.versions.restore(project.id, project.folder, versionId);
    });
  }

  // ----- Helpers -----

  /** Reads index.html; 400 if the app has not been built yet. */
  private async read(file: string): Promise<string> {
    const html = await readFile(file, 'utf8').catch(() => null);
    if (html === null) throw new BadRequestException('Build the app first, then edit it.');
    return html;
  }

  /** Shared steps for move and offset: check owner and busy, apply the change, save a version. */
  private async change(
    userId: string,
    projectId: string,
    apply: (dir: string) => Promise<{ kind: string; summary: string }>,
  ): Promise<VersionInfo> {
    const project = await this.projects.getOwned(userId, projectId);
    return this.locked(project.id, async () => {
      await this.projects.assertIdle(project.id, 'edited');
      try {
        const { kind, summary } = await apply(hostPath(project.folder));
        return await this.versions.commitChange(project.id, project.folder, kind, summary);
      } catch (err) {
        if (err instanceof EditError) throw new BadRequestException(err.message);
        throw err;
      }
    });
  }

  /** Runs `work` after any earlier change to the same project has finished. */
  private async locked<T>(projectId: string, work: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(projectId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(work);
    this.locks.set(projectId, next);
    try {
      return await next;
    } finally {
      if (this.locks.get(projectId) === next) this.locks.delete(projectId);
    }
  }
}
