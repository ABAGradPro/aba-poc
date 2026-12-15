// =============================================================================
// messages.controller.ts - the web addresses for the Messages panel.
// GET    /api/projects/:id/messages              what visitors sent
// DELETE /api/projects/:id/messages/:messageId   delete one
// (Visitors send messages through the preview server, not through here.)
// =============================================================================
import { Controller, Delete, Get, HttpCode, Param, Req } from '@nestjs/common';
import type { LoggedInRequest } from '../login/login.guard.js';
import { MessagesService, type MessageInfo } from './messages.service.js';

/** The owner's view of what visitors sent through the project's contact forms. */
@Controller('projects/:id/messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  /** List: the newest messages first. */
  @Get()
  list(@Req() req: LoggedInRequest, @Param('id') id: string): Promise<MessageInfo[]> {
    return this.messages.list(req.user!.id, id);
  }

  /** Delete one message. */
  @Delete(':messageId')
  @HttpCode(204)
  remove(
    @Req() req: LoggedInRequest,
    @Param('id') id: string,
    @Param('messageId') messageId: string,
  ): Promise<void> {
    return this.messages.remove(req.user!.id, id, messageId);
  }
}
