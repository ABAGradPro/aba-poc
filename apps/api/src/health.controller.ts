// =============================================================================
// health.controller.ts - GET /api/health answers {"status":"ok"}.
// Used to check that the API is running. It needs no login.
// =============================================================================
import { Controller, Get } from '@nestjs/common';
import { Public } from './login/login.constants.js';

@Controller()
export class HealthController {
  /** Always answers "ok" while the API is up. */
  @Public()
  @Get('health')
  health(): { status: string } {
    return { status: 'ok' };
  }
}
