// =============================================================================
// code.controller.ts - the web addresses for the Code panel (FR5).
// GET /api/projects/:id/code/files      the site's files as text
// GET /api/projects/:id/code/download   the current version as a .zip
// Only the project's owner can use them; anyone else gets 404.
// =============================================================================
import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { LoggedInRequest } from '../login/login.guard.js';
import { CodeService, type CodeFile } from './code.service.js';

@Controller('projects/:id/code')
export class CodeController {
  constructor(private readonly code: CodeService) {}

  /** View: index.html, styles.css, app.js and aba-overrides.css. */
  @Get('files')
  files(@Req() req: LoggedInRequest, @Param('id') id: string): Promise<CodeFile[]> {
    return this.code.files(req.user!.id, id);
  }

  /** Download: the browser saves it as "<project folder>.zip". */
  @Get('download')
  async download(@Req() req: LoggedInRequest, @Param('id') id: string, @Res() res: Response): Promise<void> {
    const { fileName, data } = await this.code.zip(req.user!.id, id);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(data);
  }
}
