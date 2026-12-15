// =============================================================================
// images.controller.ts - the web addresses for the Images panel.
// GET    /api/projects/:id/images         list the project's images
// POST   /api/projects/:id/images         upload one (the file is the request body)
// PATCH  /api/projects/:id/images/:file   change its description
// DELETE /api/projects/:id/images/:file   remove it
// =============================================================================
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import type { LoggedInRequest } from '../login/login.guard.js';
import { ImagesService } from './images.service.js';
import { MAX_CAPTION, MAX_IMAGE_BYTES, type ProjectImage } from './image-files.js';

/** Description change: the new caption text. */
export class CaptionDto {
  @IsString()
  @MaxLength(MAX_CAPTION)
  caption: string;
}

/** Reads the request body as bytes, stopping as soon as it is larger than the limit. */
function readBody(req: LoggedInRequest, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new PayloadTooLargeException('Images can be at most 5 MB each.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

@Controller('projects/:id/images')
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  /** List: the user's images first, then stock photos. */
  @Get()
  list(@Req() req: LoggedInRequest, @Param('id') id: string): Promise<ProjectImage[]> {
    return this.images.list(req.user!.id, id);
  }

  /** The image itself is the request body (Content-Type: application/octet-stream). */
  @Post()
  async upload(
    @Req() req: LoggedInRequest,
    @Param('id') id: string,
    @Query('name') name?: string,
    @Query('caption') caption?: string,
  ): Promise<ProjectImage> {
    // Check the name, caption and size before reading the file.
    if (typeof name !== 'string' || !name.trim() || name.length > 200) {
      throw new BadRequestException('The image needs a file name.');
    }
    if (typeof caption === 'string' && caption.length > MAX_CAPTION) {
      throw new BadRequestException(`Descriptions can be at most ${MAX_CAPTION} characters.`);
    }
    if (Number(req.headers['content-length'] ?? 0) > MAX_IMAGE_BYTES) {
      throw new PayloadTooLargeException('Images can be at most 5 MB each.');
    }
    const data = await readBody(req, MAX_IMAGE_BYTES);
    return this.images.upload(req.user!.id, id, name, typeof caption === 'string' ? caption : '', data);
  }

  /** Describe: the text Hermes is given about this image. */
  @Patch(':file')
  setCaption(
    @Req() req: LoggedInRequest,
    @Param('id') id: string,
    @Param('file') file: string,
    @Body() body: CaptionDto,
  ): Promise<ProjectImage> {
    return this.images.setCaption(req.user!.id, id, file, body.caption);
  }

  /** Remove: deletes the image file. */
  @Delete(':file')
  @HttpCode(204)
  remove(@Req() req: LoggedInRequest, @Param('id') id: string, @Param('file') file: string): Promise<void> {
    return this.images.remove(req.user!.id, id, file);
  }
}
