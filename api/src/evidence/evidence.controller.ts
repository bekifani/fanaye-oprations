import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsIn, IsString } from 'class-validator';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { extname } from 'path';
import { AuthUser, CurrentUser } from '../common/decorators';
import {
  ALLOWED_EVIDENCE_MIME,
  EvidenceKind,
  EvidenceService,
  MAX_EVIDENCE_BYTES,
  baseMime,
  uploadDir,
} from './evidence.service';

class UploadDto {
  @IsIn(['KPI_SUBMISSION', 'CHECKLIST_COMPLETION', 'TASK'])
  kind: EvidenceKind;

  @IsString()
  refId: string;
}

@Controller('evidence')
export class EvidenceController {
  constructor(private svc: EvidenceService) {}

  /** Multipart upload: fields `file`, `kind`, `refId`. Stored under a random name. */
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => cb(null, uploadDir()),
        filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
      }),
      limits: { fileSize: MAX_EVIDENCE_BYTES },
      // Browsers send codec parameters (e.g. "audio/webm;codecs=opus"); compare the base type only.
      fileFilter: (_req, file, cb) =>
        ALLOWED_EVIDENCE_MIME.includes(baseMime(file.mimetype))
          ? cb(null, true)
          : cb(new BadRequestException(`File type not allowed: ${file.mimetype}`), false),
    }),
  )
  upload(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File, @Body() dto: UploadDto) {
    return this.svc.attach(user, file, dto.kind, dto.refId);
  }

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('kind') kind: EvidenceKind,
    @Query('refId') refId: string,
  ) {
    return this.svc.listFor(user, kind, refId);
  }

  @Get(':id/download')
  async download(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const { row, stream } = await this.svc.openForDownload(user, id);
    return new StreamableFile(stream, {
      type: row.mimeType,
      disposition: `inline; filename="${encodeURIComponent(row.fileName)}"`,
    });
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.remove(user, id);
  }
}
