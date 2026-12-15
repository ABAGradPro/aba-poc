// =============================================================================
// messages.service.ts - contact-form messages sent by visitors of a site.
// The generated pages have contact forms; whatever they send is cleaned,
// limited, and saved in the Message table so the project's owner can read it.
// =============================================================================
import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { ProjectsService } from '../projects/projects.service.js';
import { isUuid } from '../projects/project-folders.js';

/** Limits, so a broken or looping page cannot fill the database. */
export const MAX_FIELDS = 20;
export const MAX_FIELD_CHARS = 2000;
export const MAX_PER_HOUR = 60;
export const KEEP_MESSAGES = 200;

/** A message as the GUI sees it. */
export interface MessageInfo {
  id: string;
  name: string;
  contact: string;
  message: string;
  /** Any other fields the form had (date, guests, ...). */
  fields: Record<string, string>;
  createdAt: Date;
}

/** What happened to a sent message (the preview server turns it into an HTTP status). */
export type SaveResult = 'saved' | 'invalid' | 'too-many' | 'no-project';

/**
 * Turns whatever a generated form sent into safe text fields: at most 20 short keys with
 * string values. Returns null when there is nothing usable.
 */
export function cleanFields(body: unknown): Record<string, string> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(body as Record<string, unknown>).slice(0, MAX_FIELDS)) {
    if (!/^[\w .-]{1,40}$/.test(key)) continue;
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') continue;
    const text = String(value).trim().slice(0, MAX_FIELD_CHARS);
    if (text) out[key] = text;
  }
  return Object.keys(out).length ? out : null;
}

/** The first field whose name is one of `names` (e.g. "email" or "mail"), or "". */
const pick = (fields: Record<string, string>, names: string[]): string => {
  for (const [key, value] of Object.entries(fields)) {
    if (names.includes(key.toLowerCase())) return value;
  }
  return '';
};

/** What visitors sent through the contact forms of a project's preview. */
@Injectable()
export class MessagesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly projects: ProjectsService,
  ) {}

  /** Called by the preview server (no login: the sender is a visitor of the generated page). */
  async save(projectId: string, body: unknown): Promise<SaveResult> {
    // 1. Check the project exists and the hourly limit is not reached.
    if (!isUuid(projectId)) return 'no-project';
    const fields = cleanFields(body);
    if (!fields) return 'invalid';
    const project = await this.database.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) return 'no-project';
    const recent = await this.database.message.count({
      where: { projectId, createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } },
    });
    if (recent >= MAX_PER_HOUR) return 'too-many';

    // 2. Pull out name, contact and message from whatever the form called them, and save.
    const name = pick(fields, ['name', 'fullname', 'full_name', 'full-name', 'your-name']);
    const contact = [pick(fields, ['email', 'e-mail', 'mail']), pick(fields, ['phone', 'tel', 'telephone', 'mobile'])]
      .filter(Boolean)
      .join(' · ');
    const message = pick(fields, ['message', 'msg', 'comment', 'comments', 'notes', 'note', 'details']);
    await this.database.message.create({
      data: { projectId, name: name.slice(0, 200), contact: contact.slice(0, 300), message, fields },
    });
    // 3. Keep only the newest ones.
    const old = await this.database.message.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      skip: KEEP_MESSAGES,
      select: { id: true },
    });
    if (old.length) await this.database.message.deleteMany({ where: { id: { in: old.map((m) => m.id) } } });
    return 'saved';
  }

  /** The owner's messages for one project, newest first. */
  async list(userId: string, projectId: string): Promise<MessageInfo[]> {
    const project = await this.projects.getOwned(userId, projectId);
    const rows = await this.database.message.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: 'desc' },
      take: KEEP_MESSAGES,
    });
    return rows.map((m) => ({
      id: m.id,
      name: m.name,
      contact: m.contact,
      message: m.message,
      fields: (m.fields ?? {}) as Record<string, string>,
      createdAt: m.createdAt,
    }));
  }

  /** Deletes one message, only from the owner's own project. */
  async remove(userId: string, projectId: string, messageId: string): Promise<void> {
    const project = await this.projects.getOwned(userId, projectId);
    if (!isUuid(messageId)) throw new NotFoundException('Message not found');
    const { count } = await this.database.message.deleteMany({ where: { id: messageId, projectId: project.id } });
    if (!count) throw new NotFoundException('Message not found');
  }
}
