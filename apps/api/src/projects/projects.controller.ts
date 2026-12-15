// =============================================================================
// projects.controller.ts - the web addresses for projects.
// POST   /api/projects       create a project
// GET    /api/projects       list my projects
// GET    /api/projects/:id   one project
// PATCH  /api/projects/:id   rename
// DELETE /api/projects/:id   delete (folder goes to the trash folder)
// Every route uses the logged-in user's id, so nobody sees others' projects.
// =============================================================================
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req } from '@nestjs/common';
import type { Project } from '../generated/prisma/client.js';
import type { LoggedInRequest } from '../login/login.guard.js';
import { CreateProjectDto } from './project.dto.js';
import { ProjectsService } from './projects.service.js';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  /** Create: a new project row and an empty folder. */
  @Post()
  create(@Req() req: LoggedInRequest, @Body() body: CreateProjectDto): Promise<Project> {
    return this.projects.create(req.user!.id, body.name);
  }

  /** List: the logged-in user's projects for the dashboard. */
  @Get()
  list(@Req() req: LoggedInRequest): Promise<Project[]> {
    return this.projects.list(req.user!.id);
  }

  /** Get: one project, only if it belongs to the logged-in user. */
  @Get(':id')
  get(@Req() req: LoggedInRequest, @Param('id') id: string): Promise<Project> {
    return this.projects.getOwned(req.user!.id, id);
  }

  /** Rename: the project's name and its folder. */
  @Patch(':id')
  rename(
    @Req() req: LoggedInRequest,
    @Param('id') id: string,
    @Body() body: CreateProjectDto,
  ): Promise<Project> {
    return this.projects.rename(req.user!.id, id, body.name);
  }

  /** Delete: database rows go, the folder moves to ~/aba-data/trash. */
  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: LoggedInRequest, @Param('id') id: string): Promise<void> {
    return this.projects.remove(req.user!.id, id);
  }
}
