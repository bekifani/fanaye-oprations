import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface ActivityInput {
  actorId?: string | null;
  subjectId?: string | null;
  projectId?: string | null;
  type: string;
  summary: string;
  entityType?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
}

export interface NotificationInput {
  title: string;
  body?: string;
  link?: string;
  type: string;
}

/** Writes the unified activity history and audit trail, and in-app notifications. */
@Injectable()
export class ActivityService {
  constructor(private prisma: PrismaService) {}

  log(input: ActivityInput) {
    return this.prisma.activityLog.create({
      data: {
        actorId: input.actorId ?? null,
        subjectId: input.subjectId ?? null,
        projectId: input.projectId ?? null,
        type: input.type,
        summary: input.summary,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        ...(input.before !== undefined ? { before: input.before as any } : {}),
        ...(input.after !== undefined ? { after: input.after as any } : {}),
      },
    });
  }

  notify(recipientIds: Array<string | null | undefined>, n: NotificationInput) {
    const unique = [...new Set(recipientIds.filter((id): id is string => !!id))];
    if (unique.length === 0) return Promise.resolve(null);
    return this.prisma.notification.createMany({
      data: unique.map((recipientId) => ({
        recipientId,
        title: n.title,
        body: n.body ?? null,
        link: n.link ?? null,
        type: n.type,
      })),
    });
  }
}
