// =============================================================================
// projects.module.ts - groups everything that works on a project.
// Projects, runs (generation with Hermes), versions and undo, click-to-edit,
// publishing, images, contact messages, the Code panel and the preview server all need the
// same project data, so they are registered together here.
// =============================================================================
import { Module } from '@nestjs/common';
import { HermesClient } from '../hermes/hermes.client.js';
import { RunsController } from '../runs/runs.controller.js';
import { RunsService } from '../runs/runs.service.js';
import { ProjectsController } from './projects.controller.js';
import { ProjectsService } from './projects.service.js';
import { VersionsController } from '../versions/versions.controller.js';
import { VersionsService } from '../versions/versions.service.js';
import { PreviewServer } from '../preview/preview.server.js';
import { EditsController } from '../edits/edits.controller.js';
import { EditsService } from '../edits/edits.service.js';
import { PublishController } from '../publish/publish.controller.js';
import { ImagesController } from '../images/images.controller.js';
import { ImagesService } from '../images/images.service.js';
import { MessagesController } from '../messages/messages.controller.js';
import { MessagesService } from '../messages/messages.service.js';
import { CodeController } from '../code/code.controller.js';
import { CodeService } from '../code/code.service.js';

@Module({
  // Controllers: the web addresses (routes).
  controllers: [ProjectsController, RunsController, VersionsController, EditsController,
    PublishController,
    ImagesController,
    MessagesController,
    CodeController,
  ],
  // Providers: the services that do the work behind those routes.
  providers: [ProjectsService, RunsService, HermesClient, VersionsService, PreviewServer,
    EditsService,
    ImagesService,
    MessagesService,
    CodeService,
  ],
  exports: [ProjectsService, RunsService],
})
export class ProjectsModule {}
