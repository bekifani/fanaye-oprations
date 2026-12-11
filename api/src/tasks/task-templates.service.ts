import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ChecklistRecurrence } from '@prisma/client';
import { AccessService } from '../common/access.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';
import { SettingsService } from '../common/settings.service';
import { dateOnly, todayKey } from '../common/time';
import { matchesRecurrence } from '../checklists/checklists.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Recurring task templates. A task instance is generated for each due day; completed instances
 * are never modified or removed, so history stays intact for tracking.
 */
@Injectable()
export class TaskTemplatesService {
  private readonly logger = new Logger(TaskTemplatesService.name);
  private lastRun = '';

  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private activity: ActivityService,
    private settings: SettingsService,
  ) {}

  async list(user: AuthUser, projectId?: string) {
    if (projectId) await this.access.assertView(user, projectId);
    return this.prisma.taskTemplate.findMany({
      where: { ...(projectId ? { projectId } : {}), active: true },
      orderBy: { createdAt: 'desc' },
      include: { project: { select: { id: true, name: true, color: true } }, assignee: { select: { id: true, fullName: true } } },
    });
  }

  async create(user: AuthUser, dto: Record<string, any>) {
    if (!dto.projectId) throw new BadRequestException('Choose a project');
    await this.access.assertView(user, dto.projectId);
    const tpl = await this.prisma.taskTemplate.create({
      data: {
        projectId: dto.projectId,
        title: String(dto.title ?? '').trim(),
        description: dto.description || null,
        priority: dto.priority ?? 'MEDIUM',
        position: dto.position || null,
        assigneeId: dto.assigneeId || null,
        recurrence: (dto.recurrence ?? 'EVERY_WORKDAY') as ChecklistRecurrence,
        weekdays: dto.weekdays || null,
        createdById: user.sub,
      },
    });
    // Create today's instance right away so the task shows up without waiting for midnight.
    await this.generateFor(todayKey((await this.settings.get()).timezoneOffsetMinutes));
    return tpl;
  }

  async update(user: AuthUser, id: string, dto: Record<string, any>) {
    const tpl = await this.prisma.taskTemplate.findUnique({ where: { id } });
    if (!tpl) throw new NotFoundException('Template not found');
    await this.access.assertView(user, tpl.projectId);
    const data: Record<string, any> = {};
    for (const k of ['title', 'description', 'priority', 'position', 'assigneeId', 'recurrence', 'weekdays', 'active']) {
      if (dto[k] !== undefined) data[k] = dto[k] === '' ? null : dto[k];
    }
    return this.prisma.taskTemplate.update({ where: { id }, data });
  }

  /** Deactivates the template. Existing task instances stay untouched. */
  async remove(user: AuthUser, id: string) {
    const tpl = await this.prisma.taskTemplate.findUnique({ where: { id } });
    if (!tpl) throw new NotFoundException('Template not found');
    await this.access.assertView(user, tpl.projectId);
    await this.prisma.taskTemplate.update({ where: { id }, data: { active: false } });
    return { ok: true };
  }

  /** Creates one task per active template that is due on the given day. Idempotent via the unique key. */
  async generateFor(day: string): Promise<number> {
    const s = await this.settings.get();
    const templates = await this.prisma.taskTemplate.findMany({ where: { active: true } });
    const occurrence = dateOnly(day);
    let created = 0;
    for (const t of templates) {
      if (!matchesRecurrence({ recurrence: t.recurrence, weekdays: t.weekdays }, day, s)) continue;
      const existing = await this.prisma.task.findUnique({
        where: { templateId_occurrenceDate: { templateId: t.id, occurrenceDate: occurrence } },
      });
      if (existing) continue;
      const task = await this.prisma.task.create({
        data: {
          projectId: t.projectId,
          title: t.title,
          description: t.description,
          priority: t.priority,
          position: t.position,
          assigneeId: t.assigneeId,
          createdById: t.createdById,
          templateId: t.id,
          occurrenceDate: occurrence,
          dueDate: occurrence,
        },
      });
      if (task.assigneeId) {
        await this.activity.notify([task.assigneeId], {
          title: 'Recurring task for today',
          body: task.title,
          link: `/tasks?task=${task.id}`,
          type: 'TASK_ASSIGNED',
        });
      }
      created++;
    }
    return created;
  }

  /** Runs every minute; generates the new day's instances once, right after local midnight. */
  @Cron('* * * * *')
  async midnightGenerate() {
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    if (this.lastRun === today) return;
    this.lastRun = today;
    try {
      const created = await this.generateFor(today);
      if (created) this.logger.log(`Created ${created} recurring task(s) for ${today}`);
    } catch (err) {
      this.logger.error('Failed to generate recurring tasks', err as Error);
    }
  }
}
