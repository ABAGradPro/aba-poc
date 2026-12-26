// =============================================================================
// code.service.ts - lets the user see and download the code ABA generated (FR5).
// The site's text files are read from the project's folder. The download is a
// .zip of the current version, made by `git archive` from the last commit, so
// it contains exactly what the preview shows. ABA's own folders (.git, .aba)
// are left out.
// =============================================================================
import { BadRequestException, Injectable } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { ProjectsService } from '../projects/projects.service.js';
import { hostPath } from '../projects/project-folders.js';

const run = promisify(execFile);

/** The files shown in the Code panel, in this order. */
export const CODE_FILES = ['index.html', 'styles.css', 'app.js', 'aba-overrides.css'];

/** Files bigger than this are not shown (the download still has them). */
const MAX_SHOWN_BYTES = 500 * 1024;

/** One file as the Code panel shows it. */
export interface CodeFile {
  name: string;
  content: string;
}

@Injectable()
export class CodeService {
  constructor(private readonly projects: ProjectsService) {}

  // ----- View -----

  /** The site's text files, for the project's owner. Missing files are skipped. */
  async files(userId: string, projectId: string): Promise<CodeFile[]> {
    const project = await this.projects.getOwned(userId, projectId);
    const dir = hostPath(project.folder);
    const out: CodeFile[] = [];
    for (const name of CODE_FILES) {
      const content = await readFile(path.join(dir, name), 'utf8').catch(() => null);
      if (content === null) continue;
      out.push({
        name,
        content: content.length > MAX_SHOWN_BYTES ? `/* ${name} is too large to show here. Download the .zip to see it. */` : content,
      });
    }
    return out;
  }

  // ----- Download -----

  /** A .zip of the current version and the file name to save it as. 400 before the first build. */
  async zip(userId: string, projectId: string): Promise<{ fileName: string; data: Buffer }> {
    const project = await this.projects.getOwned(userId, projectId);
    const dir = hostPath(project.folder);
    const built = await readFile(path.join(dir, 'index.html')).then(() => true, () => false);
    if (!built) throw new BadRequestException('Build the app first, then download it.');
    // Everything in the last commit except ABA's own .aba folder (git never includes .git).
    const { stdout } = await run(
      'git',
      ['-C', dir, 'archive', '--format=zip', `--prefix=${project.folder}/`, 'HEAD', '--', '.', ':(exclude).aba'],
      { encoding: 'buffer', maxBuffer: 100 * 1024 * 1024 },
    );
    return { fileName: `${project.folder}.zip`, data: stdout };
  }
}
