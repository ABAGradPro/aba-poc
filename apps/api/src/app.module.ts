// =============================================================================
// app.module.ts - the root module that plugs every part of the API together.
// NestJS reads this list to know which parts exist: the database connection,
// login, and projects (which in turn brings in runs, versions, edits, images,
// messages, publishing and the preview server).
// =============================================================================
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HealthController } from './health.controller.js';
import { LoginModule } from './login/login.module.js';
import { DatabaseModule } from './database/database.module.js';
import { ProjectsModule } from './projects/projects.module.js';

@Module({
  imports: [
    // A generous default for every route; login sets its own 5-per-minute limit.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    DatabaseModule,
    LoginModule,
    ProjectsModule,
  ],
  controllers: [HealthController],
  // The throttler runs before the login guard, so too many login attempts get 429.
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
