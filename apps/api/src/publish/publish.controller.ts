// =============================================================================
// publish.controller.ts - the web addresses for putting the app online.
// POST /api/projects/:id/publish    copy the current version to the droplet
// POST /api/projects/:id/rollback   go back to the previous published release
// Both are Hermes runs (aba-publish / aba-rollback skills), followed like a build.
// =============================================================================
import { Body, Controller, HttpCode, Param, Post, Req } from '@nestjs/common';
import { Length, Matches } from 'class-validator';
import type { LoggedInRequest } from '../login/login.guard.js';
import { RunsService } from '../runs/runs.service.js';

/** Publish request: the web address name the user chose. */
export class PublishDto {
  /** The address part: http://<droplet>/<slug>/ */
  @Length(1, 40)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'the address may only use lowercase letters, digits and single hyphens (e.g. amman-coffee)',
  })
  slug: string;
}

/** Publish and roll back (guide, Step 11). Both are Hermes runs, followed like a build. */
@Controller('projects/:id')
export class PublishController {
  constructor(private readonly runs: RunsService) {}

  /** Publish: 202 with a run id; progress arrives on the run's events. */
  @Post('publish')
  @HttpCode(202)
  publish(@Req() req: LoggedInRequest, @Param('id') projectId: string, @Body() body: PublishDto) {
    return this.runs.startPublish(req.user!.id, projectId, body.slug);
  }

  /** Roll back: 202 with a run id; only works after a first publish. */
  @Post('rollback')
  @HttpCode(202)
  rollback(@Req() req: LoggedInRequest, @Param('id') projectId: string) {
    return this.runs.startRollback(req.user!.id, projectId);
  }
}
