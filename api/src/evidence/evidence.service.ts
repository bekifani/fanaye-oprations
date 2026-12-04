import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createReadStream, existsSync, mkdirSync, unlinkSync } from 'fs';
import { join, resolve } from 'path';
import { AccessService } from '../common/access.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

export const MAX_EVIDENCE_BYTES = 25 * 1024 * 1024;

/** Accepted evidence types: screenshots, photos, PDFs, audio/voice notes, video and documents. */
export const ALLOWED_EVIDENCE_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/plain',
];

/** "audio/webm;codecs=opus" -> "audio/webm" */
export function baseMime(mime: string): string {
  return (mime || '').split(';')[0].trim().toLowerCase();
}

/** Upload directory, resolved at call time so .env values are already loaded. */
export function uploadDir(): string {
  const dir = resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

export type EvidenceKind = 'KPI_SUBMISSION' | 'CHECKLIST_COMPLETION' | 'TASK';

@Injectable()
export class EvidenceService {
  constructor(private prisma: PrismaService, private access: AccessService, private activity: ActivityService) {}

  /** Resolves which project and owner a piece of evidence belongs to. */
  private async resolveRef(kind: EvidenceKind, refId: string) {
    if (kind === 'KPI_SUBMISSION') {
      const sub = await this.prisma.kpiSubmission.findUnique({ where: { id: refId }, include: { kpi: true } });
      if (!sub) throw new NotFoundException('KPI submission not found');
      return { projectId: sub.kpi.projectId, ownerId: sub.employeeId, locked: sub.status === 'APPROVED' };
    }
    if (kind === 'CHECKLIST_COMPLETION') {
      const c = await this.prisma.checklistCompletion.findUnique({
        where: { id: refId },
        include: { checklistItem: true },
      });
      if (!c) throw new NotFoundException('Checklist record not found');
      return { projectId: c.checklistItem.projectId, ownerId: c.employeeId, locked: false };
    }
    const t = await this.prisma.task.findUnique({ where: { id: refId } });
    if (!t) throw new NotFoundException('Task not found');
    return { projectId: t.projectId, ownerId: t.assigneeId ?? t.createdById, locked: false };
  }

  async attach(user: AuthUser, file: Express.Multer.File, kind: EvidenceKind, refId: string) {
    if (!file) throw new BadRequestException('No file was uploaded');
    const ref = await this.resolveRef(kind, refId);
    if (kind === 'TASK') {
      await this.access.assertView(user, ref.projectId);
    } else {
      if (ref.ownerId !== user.sub) throw new ForbiddenException('You can only attach evidence to your own records');
      if (ref.locked) throw new BadRequestException('Approved reports are locked. Evidence cannot be changed.');
    }
    const row = await this.prisma.evidence.create({
      data: {
        fileName: file.originalname.slice(0, 200),
        mimeType: baseMime(file.mimetype),
        sizeBytes: file.size,
        storagePath: file.filename,
        uploadedById: user.sub,
        submissionId: kind === 'KPI_SUBMISSION' ? refId : null,
        completionId: kind === 'CHECKLIST_COMPLETION' ? refId : null,
        taskId: kind === 'TASK' ? refId : null,
      },
    });
    await this.activity.log({
      actorId: user.sub,
      projectId: ref.projectId,
      type: 'EVIDENCE_UPLOADED',
      summary: `Uploaded evidence "${row.fileName}"`,
      entityType: 'Evidence',
      entityId: row.id,
      after: { kind, refId, sizeBytes: row.sizeBytes },
    });
    return row;
  }

  async listFor(user: AuthUser, kind: EvidenceKind, refId: string) {
    const ref = await this.resolveRef(kind, refId);
    if (ref.ownerId !== user.sub) await this.access.assertView(user, ref.projectId);
    const where =
      kind === 'KPI_SUBMISSION'
        ? { submissionId: refId }
        : kind === 'CHECKLIST_COMPLETION'
          ? { completionId: refId }
          : { taskId: refId };
    return this.prisma.evidence.findMany({
      where,
      orderBy: { uploadedAt: 'asc' },
      select: { id: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true, uploadedById: true },
    });
  }

  /** Returns the stored file and its metadata after an access check. */
  async openForDownload(user: AuthUser, id: string) {
    const row = await this.prisma.evidence.findUnique({
      where: { id },
      include: { submission: { include: { kpi: true } }, completion: { include: { checklistItem: true } }, task: true },
    });
    if (!row) throw new NotFoundException('Evidence not found');
    const projectId =
      row.submission?.kpi.projectId ?? row.completion?.checklistItem.projectId ?? row.task?.projectId;
    if (row.uploadedById !== user.sub && projectId) {
      const canView = await this.access.canViewProject(user, projectId);
      if (!canView) throw new ForbiddenException('You do not have access to this evidence');
    }
    const path = join(uploadDir(), row.storagePath);
    if (!existsSync(path)) throw new NotFoundException('The file is missing from storage');
    return { row, stream: createReadStream(path) };
  }

  /** Uploader may remove evidence until the report is approved; originals are never overwritten. */
  async remove(user: AuthUser, id: string) {
    const row = await this.prisma.evidence.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Evidence not found');
    if (row.uploadedById !== user.sub) throw new ForbiddenException('Only the uploader can remove this evidence');
    if (row.submissionId) {
      const sub = await this.prisma.kpiSubmission.findUnique({ where: { id: row.submissionId } });
      if (sub?.status === 'APPROVED') throw new BadRequestException('Evidence on approved reports cannot be removed');
    }
    await this.prisma.evidence.delete({ where: { id } });
    const path = join(uploadDir(), row.storagePath);
    if (existsSync(path)) unlinkSync(path);
    return { ok: true };
  }
}
