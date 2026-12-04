import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';
import { SettingsService, CompanySettings } from '../common/settings.service';
import { addDays, dateOnly, dayKey, daysBetween, isValidKey, localMinutes, parseHHMM, todayKey, weekdayIso } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';

/** Does a recurring checklist item apply on this date? */
export function matchesRecurrence(item: { recurrence: string; weekdays?: string | null }, dateKey: string, s: CompanySettings): boolean {
  const wd = weekdayIso(dateKey);
  switch (item.recurrence) {
    case 'EVERY_CALENDAR_DAY':
      return true;
    case 'EVERY_WORKDAY':
      return s.workingWeekdays.includes(wd);
    case 'SELECTED_WEEKDAYS':
      return (item.weekdays || '').split(',').map(Number).includes(wd);
    case 'WEEKLY':
      // weekdays holds a single ISO weekday (1-7); defaults to Monday
      return Number(item.weekdays || 1) === wd;
    case 'MONTHLY':
      // weekdays holds the day of month (1-31); defaults to the 1st
      return Number(item.weekdays || 1) === Number(dateKey.slice(8, 10));
    default:
      return false;
  }
}

const ITEM_FIELDS = ['title', 'description', 'instructions', 'priority', 'dueTime', 'recurrence', 'weekdays', 'requiresEvidence', 'active', 'position'];

@Injectable()
export class ChecklistsService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private activity: ActivityService,
    private settings: SettingsService,
  ) {}

  private itemData(dto: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    for (const k of ITEM_FIELDS) if (dto[k] !== undefined) out[k] = dto[k] === '' ? null : dto[k];
    if (dto.assigneeId !== undefined) out.assigneeId = dto.assigneeId || null;
    if (out.recurrence && !['SELECTED_WEEKDAYS', 'WEEKLY', 'MONTHLY'].includes(out.recurrence)) out.weekdays = null;
    return out;
  }

  private validateItem(data: Record<string, any>) {
    if (['SELECTED_WEEKDAYS', 'WEEKLY', 'MONTHLY'].includes(data.recurrence) && !data.weekdays) {
      throw new BadRequestException('Choose the weekday(s) or day of month for this recurrence');
    }
    if (data.dueTime && !/^\d{2}:\d{2}$/.test(data.dueTime)) {
      throw new BadRequestException('Due time must be in HH:mm format');
    }
  }

  /** Checklist items for a project, optionally for one position. */
  async listItems(user: AuthUser, projectId: string, position?: string) {
    await this.access.assertView(user, projectId);
    return this.prisma.checklistItem.findMany({
      where: { projectId, ...(position ? { position } : {}) },
      orderBy: [{ position: 'asc' }, { dueTime: 'asc' }, { title: 'asc' }],
      include: { assignee: { select: { id: true, fullName: true } } },
    });
  }

  async createItem(user: AuthUser, dto: Record<string, any>) {
    await this.access.assertManage(user, dto.projectId);
    const data = this.itemData(dto);
    this.validateItem(data);
    const item = await this.prisma.checklistItem.create({
      data: { ...data, projectId: dto.projectId, title: dto.title, position: dto.position, assigneeId: dto.assigneeId || null } as any,
    });
    await this.activity.log({
      actorId: user.sub,
      projectId: dto.projectId,
      type: 'CHECKLIST_ITEM_CREATED',
      summary: `Added checklist item "${item.title}" for ${item.position}`,
      entityType: 'ChecklistItem',
      entityId: item.id,
      after: { title: item.title, position: item.position, recurrence: item.recurrence },
    });
    if (item.assigneeId) {
      await this.activity.notify([item.assigneeId], {
        title: 'New daily checklist item',
        body: item.title,
        link: `/workspace?projectId=${dto.projectId}`,
        type: 'CHECKLIST',
      });
    }
    return item;
  }

  async updateItem(user: AuthUser, id: string, dto: Record<string, any>) {
    const before = await this.prisma.checklistItem.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Checklist item not found');
    await this.access.assertManage(user, before.projectId);
    const data = this.itemData(dto);
    if (dto.assigneeId !== undefined) data.assigneeId = dto.assigneeId || null;
    const merged = { ...before, ...data };
    this.validateItem(merged);
    const after = await this.prisma.checklistItem.update({ where: { id }, data });
    await this.activity.log({
      actorId: user.sub,
      projectId: before.projectId,
      type: 'CHECKLIST_ITEM_UPDATED',
      summary: `Updated checklist item "${after.title}"`,
      entityType: 'ChecklistItem',
      entityId: id,
      before: { title: before.title, recurrence: before.recurrence, active: before.active, priority: before.priority },
      after: { title: after.title, recurrence: after.recurrence, active: after.active, priority: after.priority },
    });
    return after;
  }

  /** Items are deactivated, never deleted, so history stays intact. */
  async deactivateItem(user: AuthUser, id: string) {
    return this.updateItem(user, id, { active: false });
  }

  /** Copies every active item from one project's checklist into another project. */
  async copyTemplate(user: AuthUser, fromProjectId: string, toProjectId: string) {
    await this.access.assertManage(user, toProjectId);
    await this.access.assertView(user, fromProjectId);
    const items = await this.prisma.checklistItem.findMany({ where: { projectId: fromProjectId, active: true } });
    if (!items.length) throw new BadRequestException('The source project has no active checklist items');
    await this.prisma.checklistItem.createMany({
      data: items.map((i) => ({
        projectId: toProjectId,
        position: i.position,
        title: i.title,
        description: i.description,
        instructions: i.instructions,
        priority: i.priority,
        dueTime: i.dueTime,
        recurrence: i.recurrence,
        weekdays: i.weekdays,
        requiresEvidence: i.requiresEvidence,
        active: true,
      })),
    });
    await this.activity.log({
      actorId: user.sub,
      projectId: toProjectId,
      type: 'CHECKLIST_TEMPLATE_COPIED',
      summary: `Copied ${items.length} checklist item(s) from another project`,
      entityType: 'Project',
      entityId: fromProjectId,
    });
    return { copied: items.length };
  }

  /**
   * Builds one employee's checklist for a date. Missing records on past dates are reported
   * as MISSED; the employee can then explain why. Items are filtered by the employee's positions.
   */
  async buildDay(employeeId: string, projectId: string, dateKey: string, positionFilter?: string) {
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const assignments = await this.prisma.projectAssignment.findMany({
      where: { employeeId, projectId, active: true },
      select: { position: true },
    });
    const positions = positionFilter ? [positionFilter] : [...new Set(assignments.map((a) => a.position))];
    const emptySummary = { total: 0, completed: 0, pending: 0, missed: 0, overdue: 0, progress: 0 };
    if (!positions.length) return { date: dateKey, rows: [], summary: emptySummary };

    const items = await this.prisma.checklistItem.findMany({
      where: {
        projectId,
        active: true,
        position: { in: positions },
        OR: [{ assigneeId: null }, { assigneeId: employeeId }],
      },
      orderBy: [{ dueTime: 'asc' }, { title: 'asc' }],
    });
    const completions = await this.prisma.checklistCompletion.findMany({
      where: { employeeId, date: dateOnly(dateKey), checklistItemId: { in: items.map((i) => i.id) } },
      include: { evidence: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true } } },
    });
    const byItem = new Map(completions.map((c) => [c.checklistItemId, c]));
    const nowMin = localMinutes(new Date(), s.timezoneOffsetMinutes);

    const rows: any[] = [];
    for (const item of items) {
      const completion = byItem.get(item.id) ?? null;
      if (!completion && !matchesRecurrence(item, dateKey, s)) continue;
      const status = completion?.status ?? (dateKey < today ? 'MISSED' : 'PENDING');
      const due = item.dueTime ? parseHHMM(item.dueTime) : null;
      const open = status !== 'COMPLETED' && status !== 'NOT_APPLICABLE';
      const overdue = open && (dateKey < today || (dateKey === today && due !== null && nowMin > due));
      rows.push({ item, completion, status, overdue });
    }

    const completed = rows.filter((r) => r.status === 'COMPLETED').length;
    const applicable = rows.filter((r) => r.status !== 'NOT_APPLICABLE').length;
    return {
      date: dateKey,
      rows,
      summary: {
        total: rows.length,
        completed,
        pending: rows.filter((r) => ['PENDING', 'IN_PROGRESS', 'BLOCKED'].includes(r.status)).length,
        missed: rows.filter((r) => r.status === 'MISSED').length,
        overdue: rows.filter((r) => r.overdue).length,
        progress: applicable ? Math.round((completed / applicable) * 100) : 0,
      },
    };
  }

  async myDay(user: AuthUser, projectId: string, date?: string, employeeId?: string) {
    const target = employeeId && employeeId !== user.sub ? employeeId : user.sub;
    if (target !== user.sub) await this.access.assertManage(user, projectId);
    else await this.access.assertView(user, projectId);
    const s = await this.settings.get();
    const dateKey = date || todayKey(s.timezoneOffsetMinutes);
    if (!isValidKey(dateKey)) throw new BadRequestException('Date must be YYYY-MM-DD');
    return this.buildDay(target, projectId, dateKey);
  }

  /** Employees record their own completion, blocker, or missed reason for a day. */
  async recordCompletion(
    user: AuthUser,
    dto: { checklistItemId: string; date: string; status: string; notes?: string; missedReason?: string; employeeId?: string },
  ) {
    const item = await this.prisma.checklistItem.findUnique({ where: { id: dto.checklistItemId } });
    if (!item || !item.active) throw new NotFoundException('Checklist item not found or inactive');
    if (!isValidKey(dto.date)) throw new BadRequestException('Date must be YYYY-MM-DD');

    // Recording for someone else (their manager, a project manager or company roles) is allowed on any past date.
    const target = dto.employeeId && dto.employeeId !== user.sub ? dto.employeeId : user.sub;
    if (target !== user.sub) await this.assertCanRecordFor(user, target, item.projectId);

    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    if (dto.date > today) throw new BadRequestException('You cannot record checklist items for a future date');
    if (target === user.sub && daysBetween(dto.date, today) > 7) {
      throw new ForbiddenException('Checklist records older than 7 days can only be changed by a manager');
    }

    const holdsPosition = await this.prisma.projectAssignment.findFirst({
      where: { employeeId: target, projectId: item.projectId, position: item.position, active: true },
      select: { id: true },
    });
    if (!holdsPosition && item.assigneeId !== target) {
      throw new ForbiddenException('This checklist item is not assigned to this person');
    }
    if (dto.status === 'MISSED' && !dto.missedReason?.trim()) {
      throw new BadRequestException('Explain why this item was not completed');
    }

    const date = dateOnly(dto.date);
    const existing = await this.prisma.checklistCompletion.findUnique({
      where: { checklistItemId_employeeId_date: { checklistItemId: item.id, employeeId: target, date } },
      include: { evidence: true },
    });
    if (dto.status === 'COMPLETED' && item.requiresEvidence && (existing?.evidence.length ?? 0) === 0) {
      throw new BadRequestException('This item requires evidence. Attach a file first, then mark it completed.');
    }

    const data = {
      status: dto.status as any,
      notes: dto.notes ?? existing?.notes ?? null,
      missedReason: dto.missedReason ?? existing?.missedReason ?? null,
      completedAt: dto.status === 'COMPLETED' ? new Date() : null,
      assignmentId: holdsPosition?.id ?? existing?.assignmentId ?? null,
    };
    const saved = await this.prisma.checklistCompletion.upsert({
      where: { checklistItemId_employeeId_date: { checklistItemId: item.id, employeeId: target, date } },
      create: { ...data, checklistItemId: item.id, employeeId: target, date },
      update: data,
      include: { evidence: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true } } },
    });

    await this.activity.log({
      actorId: user.sub,
      subjectId: target,
      projectId: item.projectId,
      type: dto.status === 'COMPLETED' ? 'CHECKLIST_COMPLETED' : 'CHECKLIST_UPDATED',
      summary: `${dto.status === 'COMPLETED' ? 'Completed' : 'Updated'} "${item.title}" (${dto.date})`,
      entityType: 'ChecklistCompletion',
      entityId: saved.id,
      before: existing ? { status: existing.status } : undefined,
      after: { status: saved.status, notes: saved.notes, missedReason: saved.missedReason },
    });
    return saved;
  }

  /** Compliance per employee across a date range: completed, missed, and in progress counts. */
  /** Managers, project managers and company roles may record checklist items for their team. */
  private async assertCanRecordFor(user: AuthUser, employeeId: string, projectId: string) {
    const emp = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { managerId: true } });
    if (!emp) throw new NotFoundException('Employee not found');
    if (this.access.hasCompanyView(user) || emp.managerId === user.sub) return;
    await this.access.assertManage(user, projectId);
  }

  /**
   * Matrix for one employee: checklist tasks down the side, days (or weeks) across the top.
   * Each cell counts the occurrences that were done, missed, still open or not applicable.
   */
  async matrix(user: AuthUser, q: { projectId: string; employeeId?: string; from: string; to: string; view?: string }) {
    const target = q.employeeId && q.employeeId !== user.sub ? q.employeeId : user.sub;
    if (target !== user.sub) {
      const emp = await this.prisma.employee.findUnique({ where: { id: target }, select: { managerId: true } });
      if (!emp) throw new NotFoundException('Employee not found');
      // The employee's own manager, project managers and company roles may view the matrix.
      if (!this.access.hasCompanyView(user) && emp.managerId !== user.sub) {
        await this.access.assertManage(user, q.projectId);
      }
    } else {
      await this.access.assertView(user, q.projectId);
    }
    if (!isValidKey(q.from) || !isValidKey(q.to)) throw new BadRequestException('Dates must be YYYY-MM-DD');
    if (q.from > q.to) throw new BadRequestException('"From" must be before "To"');
    const weekly = q.view === 'weekly';
    if (daysBetween(q.from, q.to) > (weekly ? 370 : 92)) {
      throw new BadRequestException(weekly ? 'Weekly view covers up to a year' : 'Daily view covers up to 3 months');
    }

    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const assignments = await this.prisma.projectAssignment.findMany({
      where: { employeeId: target, projectId: q.projectId, active: true },
      select: { position: true },
    });
    const positions = [...new Set(assignments.map((a) => a.position))];
    const items = positions.length
      ? await this.prisma.checklistItem.findMany({
          where: {
            projectId: q.projectId,
            active: true,
            position: { in: positions },
            OR: [{ assigneeId: null }, { assigneeId: target }],
          },
          orderBy: [{ position: 'asc' }, { dueTime: 'asc' }, { title: 'asc' }],
        })
      : [];
    const records = items.length
      ? await this.prisma.checklistCompletion.findMany({
          where: {
            employeeId: target,
            checklistItemId: { in: items.map((i) => i.id) },
            date: { gte: dateOnly(q.from), lte: dateOnly(q.to) },
          },
          select: { checklistItemId: true, date: true, status: true },
        })
      : [];
    const recorded = new Map(records.map((r) => [`${r.checklistItemId}|${dayKey(r.date)}`, r.status as string]));

    const colOf = (dateKey: string) => (weekly ? addDays(dateKey, -(weekdayIso(dateKey) - 1)) : dateKey);
    const columns: string[] = [];
    const firstCol = colOf(q.from);
    for (let c = firstCol; c <= q.to; c = addDays(c, weekly ? 7 : 1)) columns.push(c);

    const rows: any[] = [];
    for (const item of items) {
      const cells: Record<string, { total: number; done: number; missed: number; open: number; na: number; days: { date: string; status: string }[] }> = {};
      for (let d = q.from; d <= q.to; d = addDays(d, 1)) {
        const status = recorded.get(`${item.id}|${d}`);
        if (!status && !matchesRecurrence(item, d, s)) continue; // not due that day
        const effective = status ?? (d < today ? 'MISSED' : 'PENDING');
        const key = colOf(d);
        if (!cells[key]) cells[key] = { total: 0, done: 0, missed: 0, open: 0, na: 0, days: [] };
        const cell = cells[key];
        cell.total++;
        cell.days.push({ date: d, status: effective });
        if (effective === 'COMPLETED') cell.done++;
        else if (effective === 'MISSED') cell.missed++;
        else if (effective === 'NOT_APPLICABLE') cell.na++;
        else cell.open++;
      }
      const all = Object.values(cells);
      const total = all.reduce((n, c) => n + c.total - c.na, 0);
      if (total === 0 && all.length === 0) continue;
      rows.push({
        item: { id: item.id, title: item.title, position: item.position, dueTime: item.dueTime, recurrence: item.recurrence },
        cells,
        done: all.reduce((n, c) => n + c.done, 0),
        total,
      });
    }

    return { employeeId: target, projectId: q.projectId, view: weekly ? 'weekly' : 'daily', from: q.from, to: q.to, today, columns, rows };
  }

  async compliance(user: AuthUser, projectId: string, from: string, to: string) {
    await this.access.assertManage(user, projectId);
    const rows = await this.prisma.checklistCompletion.findMany({
      where: {
        checklistItem: { projectId },
        date: { gte: dateOnly(from), lte: dateOnly(to) },
      },
      select: { status: true, employeeId: true, employee: { select: { fullName: true } } },
    });
    const byEmp = new Map<string, any>();
    for (const r of rows) {
      const e = byEmp.get(r.employeeId) ?? { employeeId: r.employeeId, fullName: r.employee.fullName, completed: 0, missed: 0, other: 0 };
      if (r.status === 'COMPLETED') e.completed++;
      else if (r.status === 'MISSED') e.missed++;
      else e.other++;
      byEmp.set(r.employeeId, e);
    }
    return [...byEmp.values()].map((e) => ({
      ...e,
      completionRate: e.completed + e.missed + e.other ? Math.round((e.completed / (e.completed + e.missed + e.other)) * 100) : 0,
    }));
  }
}
