// =============================================================================
// runs.controller.ts - the web addresses for generating an app.
// POST /api/projects/:id/runs   start from the user's prompt (Hermes plans first)
// GET  /api/projects/:id/plan   the plan waiting for approval, if any
// POST /api/runs/:id/approve    approve the plan: build the app (FR17)
// POST /api/runs/:id/revise     ask for changes: Hermes makes a new plan
// POST /api/runs/:id/reject     reject the plan: nothing is built
// GET  /api/runs/:id/events     live progress of a run (Server-Sent Events)
// A "run" is one job given to Hermes. The work is in runs.service.ts.
// =============================================================================
import { Body, Controller, Get, HttpCode, Param, Post, Req, Sse, type MessageEvent } from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import type { LoggedInRequest } from '../login/login.guard.js';
import { RevisePlanDto, StartRunDto } from '../projects/project.dto.js';
import { RunsService, type RunStatus } from './runs.service.js';

@Controller()
export class RunsController {
  constructor(private readonly runs: RunsService) {}

  /** Answers 202 with the run id immediately; progress arrives on the events stream. */
  @Post('projects/:id/runs')
  @HttpCode(202)
  start(
    @Req() req: LoggedInRequest,
    @Param('id') projectId: string,
    @Body() body: StartRunDto,
  ): Promise<{ runId: string }> {
    return this.runs.start(req.user!.id, projectId, body.prompt);
  }

  // ----- Plan approval (FR17) -----

  /** The plan waiting for the user's answer, or { pending: null }. */
  @Get('projects/:id/plan')
  pendingPlan(@Req() req: LoggedInRequest, @Param('id') projectId: string) {
    return this.runs.pendingPlan(req.user!.id, projectId);
  }

  /** Answers 202 at once; the build's progress arrives on the same run's events stream. */
  @Post('runs/:id/approve')
  @HttpCode(202)
  approve(@Req() req: LoggedInRequest, @Param('id') runId: string): Promise<{ runId: string }> {
    return this.runs.approvePlan(req.user!.id, runId);
  }

  /** Answers 202 at once; the new plan arrives on the same run's events stream. */
  @Post('runs/:id/revise')
  @HttpCode(202)
  revise(
    @Req() req: LoggedInRequest,
    @Param('id') runId: string,
    @Body() body: RevisePlanDto,
  ): Promise<{ runId: string }> {
    return this.runs.revisePlan(req.user!.id, runId, body.changes);
  }

  @Post('runs/:id/reject')
  @HttpCode(200)
  reject(@Req() req: LoggedInRequest, @Param('id') runId: string): Promise<{ status: RunStatus }> {
    return this.runs.rejectPlan(req.user!.id, runId);
  }

  /** Server-Sent Events: one message per step of the run. */
  @Sse('runs/:id/events')
  async events(@Req() req: LoggedInRequest, @Param('id') runId: string): Promise<Observable<MessageEvent>> {
    const stream = await this.runs.events(req.user!.id, runId);
    return stream.pipe(map((data) => ({ data })));
  }
}
