import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';
import { isValidKey, parseOptionalDate } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';

const TASK_FIELDS = ['title', 'description', 'priority', 'status', 'position'];

@Injectable()
export class TasksService {
  constructor(private prisma: PrismaService, private access: AccessService, private activity: ActivityService) {}

  async list(
    user: AuthUser,
    q: { projectId?: string; assigneeId?: string; status?: string; mine?: boolean; overdue?: boolean; dueOn?: string },
  ) {
    const where: any = {};
    if (q.projectId) {
      await this.access.assertView(user, q.projectId);
      where.projectId = q.projectId;
    } else if (!this.access.hasCompanyView(user)) {
      const scope = await this.access.projectFilter(user);
      where.OR = [{ ...(scope.projectId ? { projectId: scope.projectId } : {}) }, { assigneeId: user.sub }, { createdById: user.sub }];
    }
    if (q.mine) where.assigneeId = user.sub;
    else if (q.assigneeId) where.assigneeId = q.assigneeId;
    if (q.status) where.status = q.status;
    if (q.dueOn) {
      // Tasks due on one calendar day (UTC day bounds; the date key is the company's local date).
      if (!isValidKey(q.dueOn)) throw new BadRequestException('dueOn must be YYYY-MM-DD');
      const start = new Date(`${q.dueOn}T00:00:00.000Z`);
      where.dueDate = { gte: start, lt: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
    }
    if (q.overdue) {
      where.dueDate = { lt: new Date() };
      where.status = { notIn: ['DONE', 'SKIPPED'] };
    }
    return this.prisma.task.findMany({
      where,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      take: 500,
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, fullName: true } },
        createdBy: { select: { id: true, fullName: true } },
        template: { select: { id: true, recurrence: true } },
        _count: { select: { subtasks: true, comments: true } },
      },
    });
  }

  async create(
    user: AuthUser,
    dto: {
      projectId: string;
      title: string;
      description?: string;
      priority?: any;
      status?: any;
      position?: string;
      dueDate?: string;
      assigneeId?: string;
      parentId?: string;
    },
  ) {
    await this.access.assertView(user, dto.projectId);
    if (dto.parentId) {
      const parent = await this.prisma.task.findUnique({ where: { id: dto.parentId } });
      if (!parent || parent.projectId !== dto.projectId) throw new BadRequestException('Parent task must be in the same project');
    }
    const task = await this.prisma.task.create({
      data: {
        projectId: dto.projectId,
        title: dto.title.trim(),
        description: dto.description || null,
        priority: dto.priority ?? 'MEDIUM',
        status: dto.status ?? 'NOT_STARTED',
        position: dto.position || null,
        dueDate: parseOptionalDate(dto.dueDate),
        assigneeId: dto.assigneeId || null,
        parentId: dto.parentId || null,
        createdById: user.sub,
      },
    });
    await this.activity.log({
      actorId: user.sub,
      subjectId: task.assigneeId,
      projectId: dto.projectId,
      type: 'TASK_CREATED',
      summary: `Created task "${task.title}"`,
      entityType: 'Task',
      entityId: task.id,
      after: { title: task.title, status: task.status, assigneeId: task.assigneeId },
    });
    if (task.assigneeId && task.assigneeId !== user.sub) {
      await this.activity.notify([task.assigneeId], {
        title: 'New task assigned',
        body: task.title,
        link: `/tasks?task=${task.id}`,
        type: 'TASK_ASSIGNED',
      });
    }
    return task;
  }

  async get(user: AuthUser, id: string) {
    const task = await this.prisma.task.findUnique({
      where: { id },
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, fullName: true } },
        createdBy: { select: { id: true, fullName: true } },
        parent: { select: { id: true, title: true } },
        subtasks: {
          orderBy: { createdAt: 'asc' },
          select: { id: true, title: true, status: true, dueDate: true, assignee: { select: { id: true, fullName: true } } },
        },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, fullName: true } } },
        },
        evidence: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true } },
      },
    });
    if (!task) throw new NotFoundException('Task not found');
    await this.access.assertView(user, task.projectId);
    return task;
  }

  async update(user: AuthUser, id: string, dto: Record<string, any>) {
    const before = await this.prisma.task.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Task not found');
    const canEdit =
      (await this.access.canManageProject(user, before.projectId)) ||
      before.createdById === user.sub ||
      before.assigneeId === user.sub;
    if (!canEdit) throw new ForbiddenException('Only the assignee, creator or project managers can update this task');

    const data: Record<string, any> = {};
    for (const k of TASK_FIELDS) if (dto[k] !== undefined) data[k] = dto[k] === '' ? null : dto[k];
    if (dto.dueDate !== undefined) data.dueDate = parseOptionalDate(dto.dueDate);
    if (dto.assigneeId !== undefined) data.assigneeId = dto.assigneeId || null;
    if (dto.status !== undefined) data.completedAt = dto.status === 'DONE' ? new Date() : null;

    const after = await this.prisma.task.update({ where: { id }, data });
    const statusChanged = before.status !== after.status;
    await this.activity.log({
      actorId: user.sub,
      subjectId: after.assigneeId,
      projectId: after.projectId,
      type: statusChanged ? 'TASK_STATUS_CHANGED' : 'TASK_UPDATED',
      summary: statusChanged
        ? `Moved "${after.title}" from ${before.status} to ${after.status}`
        : `Updated task "${after.title}"`,
      entityType: 'Task',
      entityId: id,
      before: { status: before.status, assigneeId: before.assigneeId, dueDate: before.dueDate },
      after: { status: after.status, assigneeId: after.assigneeId, dueDate: after.dueDate },
    });
    if (after.assigneeId && after.assigneeId !== before.assigneeId && after.assigneeId !== user.sub) {
      await this.activity.notify([after.assigneeId], {
        title: 'Task assigned to you',
        body: after.title,
        link: `/tasks?task=${id}`,
        type: 'TASK_ASSIGNED',
      });
    }
    return after;
  }

  async comment(user: AuthUser, id: string, body: string) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');
    await this.access.assertView(user, task.projectId);
    // Comments by people who manage the project are marked as management notes.
    const management = await this.access.canManageProject(user, task.projectId);
    const c = await this.prisma.taskComment.create({
      data: { taskId: id, authorId: user.sub, body: body.trim(), management },
      include: { author: { select: { id: true, fullName: true } } },
    });
    const notifyIds = [task.assigneeId, task.createdById].filter((x) => x && x !== user.sub);
    await this.activity.notify(notifyIds, {
      title: 'New comment on a task',
      body: `${task.title}: ${body.trim().slice(0, 120)}`,
      link: `/tasks?task=${id}`,
      type: 'TASK_COMMENT',
    });
    return c;
  }

  async remove(user: AuthUser, id: string) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');
    const canDelete = (await this.access.canManageProject(user, task.projectId)) || task.createdById === user.sub;
    if (!canDelete) throw new ForbiddenException('Only the creator or project managers can delete this task');
    await this.prisma.task.delete({ where: { id } });
    await this.activity.log({
      actorId: user.sub,
      projectId: task.projectId,
      type: 'TASK_DELETED',
      summary: `Deleted task "${task.title}"`,
      entityType: 'Task',
      entityId: id,
      before: { title: task.title, status: task.status },
    });
    return { ok: true };
  }
}
