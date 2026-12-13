import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';
import { ClockService } from '../common/clock.service';
import { SettingsService } from '../common/settings.service';
import { addDays, dateOnly, round1, round2, todayKey } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';
import { achievementPct, aggregate, periodWindow } from './kpi-math';

const OPEN_FOR_EDIT = ['DRAFT', 'REJECTED', 'REVISION_REQUESTED'];
const PENDING_REVIEW = ['SUBMITTED', 'UNDER_REVIEW'];
const OPS_NOTE = 'ops:checklist';
const DAILY_OPS_KPI = 'Daily checklist completion';
const WEEKLY_OPS_KPI = 'Weekly checklist completion';

@Injectable()
export class KpisService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private activity: ActivityService,
    private settings: SettingsService,
    private clock: ClockService,
  ) {}

  // ---------- Definitions ----------

  async listDefinitions(user: AuthUser, projectId: string, active?: boolean) {
    await this.access.assertView(user, projectId);
    return this.prisma.kpiDefinition.findMany({
      where: { projectId, ...(active === undefined ? {} : { active }) },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      include: { assignee: { select: { id: true, fullName: true } } },
    });
  }

  private definitionData(dto: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    const keys = [
      'name', 'description', 'measurementType', 'unit', 'target', 'period', 'aggregation',
      'weight', 'maxContribution', 'requiresEvidence', 'requiresApproval', 'position', 'active',
    ];
    for (const k of keys) if (dto[k] !== undefined) out[k] = dto[k] === '' ? null : dto[k];
    if (dto.assigneeId !== undefined) out.assigneeId = dto.assigneeId || null;
    if (dto.startDate !== undefined) out.startDate = dateOnly(String(dto.startDate).slice(0, 10));
    if (dto.endDate !== undefined) out.endDate = dto.endDate ? dateOnly(String(dto.endDate).slice(0, 10)) : null;
    return out;
  }

  private validateDefinition(d: Record<string, any>) {
    if (d.target !== undefined && !(Number(d.target) > 0)) throw new BadRequestException('Target must be greater than zero');
    if (d.weight !== undefined && !(Number(d.weight) > 0)) throw new BadRequestException('Weight must be greater than zero');
    if (d.maxContribution !== undefined && !(Number(d.maxContribution) >= 100)) {
      throw new BadRequestException('Maximum contribution must be at least 100%');
    }
  }

  async createDefinition(user: AuthUser, dto: Record<string, any>) {
    await this.access.assertManage(user, dto.projectId);
    this.validateDefinition(dto);
    const s = await this.settings.get();
    const data = this.definitionData({ ...dto, maxContribution: dto.maxContribution ?? s.kpiMaxContribution });
    const kpi = await this.prisma.kpiDefinition.create({
      data: { ...data, projectId: dto.projectId, createdById: user.sub, name: dto.name, target: Number(dto.target) } as any,
    });
    await this.activity.log({
      actorId: user.sub,
      projectId: dto.projectId,
      type: 'KPI_CREATED',
      summary: `Created KPI "${kpi.name}" (target ${kpi.target} per ${kpi.period.toLowerCase()})`,
      entityType: 'KpiDefinition',
      entityId: kpi.id,
      after: { name: kpi.name, target: kpi.target, period: kpi.period, assigneeId: kpi.assigneeId, position: kpi.position },
    });
    if (kpi.assigneeId) {
      await this.activity.notify([kpi.assigneeId], {
        title: 'New KPI assigned',
        body: `${kpi.name}: target ${kpi.target} ${kpi.unit ?? ''} per ${kpi.period.toLowerCase()}`,
        link: `/kpis?projectId=${dto.projectId}`,
        type: 'KPI_ASSIGNED',
      });
    }
    return kpi;
  }

  /** Changes apply to future reporting periods; previously submitted values are kept. */
  async updateDefinition(user: AuthUser, id: string, dto: Record<string, any>) {
    const before = await this.prisma.kpiDefinition.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('KPI not found');
    await this.access.assertManage(user, before.projectId);
    this.validateDefinition(dto);
    const after = await this.prisma.kpiDefinition.update({ where: { id }, data: this.definitionData(dto) });
    await this.activity.log({
      actorId: user.sub,
      projectId: before.projectId,
      type: 'KPI_UPDATED',
      summary: `Updated KPI "${after.name}"`,
      entityType: 'KpiDefinition',
      entityId: id,
      before: { target: before.target, weight: before.weight, active: before.active, period: before.period },
      after: { target: after.target, weight: after.weight, active: after.active, period: after.period },
    });
    return after;
  }

  // ---------- Calculations ----------

  /** KPIs that apply to one employee in one project: assigned to them, to their position, or to everyone. */
  async applicableKpis(employeeId: string, projectId: string) {
    const positions = (
      await this.prisma.projectAssignment.findMany({
        where: { employeeId, projectId, active: true },
        select: { position: true },
      })
    ).map((a) => a.position);
    return this.prisma.kpiDefinition.findMany({
      where: {
        projectId,
        active: true,
        OR: [
          { assigneeId: employeeId },
          { assigneeId: null, position: null },
          { assigneeId: null, position: { in: positions } },
        ],
      },
      orderBy: { name: 'asc' },
    });
  }

  /** Result for one KPI in the reporting window containing dateKey. Only APPROVED values count. */
  async windowResult(kpi: any, employeeId: string, dateKey: string) {
    const w = periodWindow(kpi.period, dateKey);
    const subs = await this.prisma.kpiSubmission.findMany({
      where: { kpiId: kpi.id, employeeId, periodStart: dateOnly(w.start) },
      orderBy: { submittedAt: 'desc' },
      include: {
        evidence: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true } },
        reviewedBy: { select: { id: true, fullName: true } },
      },
    });
    const approved = subs
      .filter((s) => s.status === 'APPROVED')
      .map((s) => ({ value: s.approvedValue ?? s.value, submittedAt: s.submittedAt }));
    const actual = aggregate(kpi.aggregation, approved);
    const achievement = achievementPct(actual, kpi.target, kpi.maxContribution);
    return {
      kpi: {
        id: kpi.id,
        projectId: kpi.projectId,
        name: kpi.name,
        description: kpi.description,
        unit: kpi.unit,
        measurementType: kpi.measurementType,
        period: kpi.period,
        aggregation: kpi.aggregation,
        requiresEvidence: kpi.requiresEvidence,
        requiresApproval: kpi.requiresApproval,
      },
      window: w,
      target: kpi.target,
      actual: round2(actual),
      remaining: round2(Math.max(0, kpi.target - actual)),
      achievement: round1(achievement),
      weight: kpi.weight,
      approvedCount: approved.length,
      pendingCount: subs.filter((s) => PENDING_REVIEW.includes(s.status)).length,
      submissions: subs,
    };
  }

  /** Weighted performance = sum(achievement x weight) / sum(weight). */
  async performance(employeeId: string, dateKey: string, projectId?: string, period?: string) {
    let projectIds: string[];
    if (projectId) {
      projectIds = [projectId];
    } else {
      const rows = await this.prisma.projectAssignment.findMany({
        where: { employeeId, active: true },
        select: { projectId: true },
      });
      projectIds = [...new Set(rows.map((r) => r.projectId))];
    }
    let kpis: any[] = [];
    for (const pid of projectIds) kpis = kpis.concat(await this.applicableKpis(employeeId, pid));
    if (period) kpis = kpis.filter((k) => k.period === period);

    const items: any[] = [];
    for (const k of kpis) items.push(await this.windowResult(k, employeeId, dateKey));
    const totalWeight = items.reduce((s, i) => s + i.weight, 0);
    const weighted =
      totalWeight > 0 ? round1(items.reduce((s, i) => s + i.achievement * i.weight, 0) / totalWeight) : null;
    const ops = await this.opsFromItems(items);
    return { employeeId, date: dateKey, weighted, items, ops };
  }

  private opsFromItems(items: any[]) {
    const daily = items.find((i) => i.kpi.name === DAILY_OPS_KPI);
    const weekly = items.find((i) => i.kpi.name === WEEKLY_OPS_KPI);
    return {
      dailyPct: daily?.actual ?? null,
      weeklyPct: weekly?.actual ?? null,
      daily: daily ? { actual: daily.actual, target: daily.target, achievement: daily.achievement } : null,
      weekly: weekly ? { actual: weekly.actual, target: weekly.target, achievement: weekly.achievement } : null,
    };
  }

  /** Writes checklist completion % onto the position's daily/weekly operating KPIs (auto-approved). */
  async syncFromChecklist(employeeId: string, projectId: string, dateKey: string, day: { rows: any[] }) {
    const assignment = await this.prisma.projectAssignment.findFirst({
      where: { employeeId, projectId, active: true },
      select: { position: true },
    });
    if (!assignment) return;
    const score = (cadence: 'daily' | 'weekly') => {
      const rows = (day.rows ?? []).filter((r: any) => r.cadence === cadence && r.status !== 'NOT_APPLICABLE');
      if (!rows.length) return null;
      const done = rows.filter((r: any) => r.status === 'COMPLETED').length;
      return round1((done / rows.length) * 100);
    };
    const dailyPct = score('daily');
    const weeklyPct = score('weekly');
    if (dailyPct !== null) {
      await this.upsertOpsValue(employeeId, projectId, assignment.position, DAILY_OPS_KPI, 'DAILY', dateKey, dailyPct);
    }
    if (weeklyPct !== null) {
      await this.upsertOpsValue(employeeId, projectId, assignment.position, WEEKLY_OPS_KPI, 'WEEKLY', dateKey, weeklyPct);
    }
  }

  private async upsertOpsValue(
    employeeId: string,
    projectId: string,
    position: string,
    name: string,
    period: 'DAILY' | 'WEEKLY',
    dateKey: string,
    value: number,
  ) {
    let kpi = await this.prisma.kpiDefinition.findFirst({
      where: { projectId, position, name, active: true },
    });
    if (!kpi) {
      kpi = await this.prisma.kpiDefinition.create({
        data: {
          projectId,
          position,
          name,
          description: 'Filled automatically from completed checklist work.',
          measurementType: 'PERCENTAGE',
          unit: '%',
          target: 100,
          period,
          aggregation: 'LATEST',
          weight: 1,
          requiresEvidence: false,
          requiresApproval: false,
        },
      });
    }
    const w = periodWindow(kpi.period, dateKey);
    const existing = await this.prisma.kpiSubmission.findFirst({
      where: { kpiId: kpi.id, employeeId, periodStart: dateOnly(w.start), notes: OPS_NOTE },
    });
    const data = {
      value,
      approvedValue: value,
      status: 'APPROVED' as const,
      notes: OPS_NOTE,
      submittedAt: new Date(),
      reviewedAt: new Date(),
      periodStart: dateOnly(w.start),
      periodEnd: dateOnly(w.end),
    };
    if (existing) {
      await this.prisma.kpiSubmission.update({ where: { id: existing.id }, data });
    } else {
      await this.prisma.kpiSubmission.create({
        data: { ...data, kpiId: kpi.id, employeeId },
      });
    }
  }

  /** Performance for an employee; only the employee or company-wide roles may view it. */
  async performanceFor(user: AuthUser, employeeId: string, dateKey: string, projectId?: string, period?: string) {
    if (employeeId !== user.sub && !this.access.hasCompanyView(user)) {
      throw new ForbiddenException('You can only view your own performance');
    }
    return this.performance(employeeId, dateKey, projectId, period);
  }

  /** Weighted performance for each recent week, newest first. */
  async history(user: AuthUser, employeeId: string, weeks: number, projectId?: string) {
    if (employeeId !== user.sub && !this.access.hasCompanyView(user)) {
      throw new ForbiddenException('You can only view your own KPI history');
    }
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const rows: any[] = [];
    for (let i = 0; i < weeks; i++) {
      const dk = addDays(today, -7 * i);
      const perf = await this.performance(employeeId, dk, projectId, 'WEEKLY');
      rows.push({ week: periodWindow('WEEKLY', dk).start, weighted: perf.weighted, kpiCount: perf.items.length });
    }
    return rows.reverse();
  }

  /** Each team member's performance on a project for the period containing date. */
  async projectSummary(user: AuthUser, projectId: string, dateKey: string) {
    await this.access.assertView(user, projectId);
    const assignments = await this.prisma.projectAssignment.findMany({
      where: { projectId, active: true },
      include: { employee: { select: { id: true, fullName: true, employeeCode: true } } },
    });
    const seen = new Set<string>();
    const rows: any[] = [];
    for (const a of assignments) {
      if (seen.has(a.employeeId)) continue;
      seen.add(a.employeeId);
      const perf = await this.performance(a.employeeId, dateKey, projectId);
      rows.push({
        employee: a.employee,
        positions: assignments.filter((x) => x.employeeId === a.employeeId).map((x) => x.position),
        weighted: perf.weighted,
        items: perf.items.map((i) => ({
          kpi: i.kpi.name,
          period: i.kpi.period,
          target: i.target,
          actual: i.actual,
          achievement: i.achievement,
          pendingCount: i.pendingCount,
        })),
      });
    }
    return rows;
  }

  // ---------- Submissions ----------

  private async notifyReviewers(kpi: { projectId: string; name: string }, submitterName: string, submissionId: string, employeeId: string) {
    // The employee's manager and the project's managers are all notified.
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { managerId: true } });
    const project = await this.prisma.project.findUnique({
      where: { id: kpi.projectId },
      select: { projectManagerId: true, operationalManagerId: true },
    });
    const recipients = [...new Set([employee?.managerId, project?.projectManagerId, project?.operationalManagerId].filter(Boolean) as string[])];
    await this.activity.notify(
      recipients,
      {
        title: 'KPI report awaiting review',
        body: `${submitterName}: ${kpi.name}`,
        link: `/approvals?submission=${submissionId}`,
        type: 'KPI_APPROVAL_REQUEST',
      },
    );
  }

  async createSubmission(
    user: AuthUser,
    dto: { kpiId: string; value: number; notes?: string; periodDate?: string; draft?: boolean },
  ) {
    const kpi = await this.prisma.kpiDefinition.findUnique({ where: { id: dto.kpiId } });
    if (!kpi || !kpi.active) throw new NotFoundException('KPI not found or inactive');
    const applicable = await this.applicableKpis(user.sub, kpi.projectId);
    if (!applicable.some((k) => k.id === kpi.id)) throw new ForbiddenException('This KPI is not assigned to you');
    await this.clock.assertClockedIn(user.sub);
    if (typeof dto.value !== 'number' || Number.isNaN(dto.value) || dto.value < 0) {
      throw new BadRequestException('Enter a valid achieved value (0 or more)');
    }
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const dateKey = dto.periodDate || today;
    if (dateKey > today) throw new BadRequestException('You cannot report a future period');
    const w = periodWindow(kpi.period, dateKey);

    // Each call is one entry. A period can hold many entries (e.g. morning and afternoon for a daily
    // target); the window total adds up the approved ones, so no per-period uniqueness is enforced.
    const draft = !!dto.draft;
    if (!draft && kpi.requiresEvidence) {
      throw new BadRequestException('This KPI requires evidence. Save as draft, attach evidence, then submit.');
    }
    const status = draft ? 'DRAFT' : kpi.requiresApproval ? 'SUBMITTED' : 'APPROVED';
    const submitter = await this.prisma.employee.findUnique({ where: { id: user.sub }, select: { fullName: true } });

    const sub = await this.prisma.kpiSubmission.create({
      data: {
        kpiId: kpi.id,
        employeeId: user.sub,
        periodStart: dateOnly(w.start),
        periodEnd: dateOnly(w.end),
        value: dto.value,
        notes: dto.notes || null,
        status,
        submittedAt: new Date(),
        approvedValue: status === 'APPROVED' ? dto.value : null,
        reviewedAt: status === 'APPROVED' ? new Date() : null,
      },
    });
    if (status === 'SUBMITTED') await this.notifyReviewers(kpi, submitter?.fullName ?? 'An employee', sub.id, user.sub);
    await this.activity.log({
      actorId: user.sub,
      subjectId: user.sub,
      projectId: kpi.projectId,
      type: status === 'DRAFT' ? 'KPI_DRAFT_SAVED' : 'KPI_SUBMITTED',
      summary: `${status === 'DRAFT' ? 'Saved draft' : 'Submitted'} ${kpi.name}: ${dto.value} (${w.start})`,
      entityType: 'KpiSubmission',
      entityId: sub.id,
      after: { value: dto.value, status },
    });
    return sub;
  }

  async editSubmission(user: AuthUser, id: string, dto: { value?: number; notes?: string }) {
    const sub = await this.prisma.kpiSubmission.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException('Submission not found');
    if (sub.employeeId !== user.sub) throw new ForbiddenException('You can only edit your own submissions');
    if (!OPEN_FOR_EDIT.includes(sub.status)) {
      throw new ForbiddenException('Submitted or approved reports cannot be edited. Approved values are locked.');
    }
    if (dto.value !== undefined && (Number.isNaN(dto.value) || dto.value < 0)) {
      throw new BadRequestException('Enter a valid achieved value (0 or more)');
    }
    const updated = await this.prisma.kpiSubmission.update({
      where: { id },
      data: {
        ...(dto.value !== undefined ? { value: dto.value } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
      },
    });
    await this.activity.log({
      actorId: user.sub,
      subjectId: user.sub,
      type: 'KPI_DRAFT_EDITED',
      summary: 'Edited a KPI report',
      entityType: 'KpiSubmission',
      entityId: id,
      before: { value: sub.value, notes: sub.notes },
      after: { value: updated.value, notes: updated.notes },
    });
    return updated;
  }

  /** Employee sends a draft or a corrected report for review. */
  async submit(user: AuthUser, id: string) {
    const sub = await this.prisma.kpiSubmission.findUnique({
      where: { id },
      include: { kpi: true, evidence: { select: { id: true } } },
    });
    if (!sub) throw new NotFoundException('Submission not found');
    if (sub.employeeId !== user.sub) throw new ForbiddenException('You can only submit your own reports');
    await this.clock.assertClockedIn(user.sub);
    if (!OPEN_FOR_EDIT.includes(sub.status)) throw new BadRequestException('This report has already been submitted');
    if (sub.kpi.requiresEvidence && sub.evidence.length === 0) {
      throw new BadRequestException('Attach evidence before submitting this KPI');
    }
    const status = sub.kpi.requiresApproval ? 'SUBMITTED' : 'APPROVED';
    const updated = await this.prisma.kpiSubmission.update({
      where: { id },
      data: {
        status,
        submittedAt: new Date(),
        approvedValue: status === 'APPROVED' ? sub.value : null,
        reviewedAt: status === 'APPROVED' ? new Date() : null,
      },
    });
    if (status === 'SUBMITTED') {
      const submitter = await this.prisma.employee.findUnique({ where: { id: user.sub }, select: { fullName: true } });
      await this.notifyReviewers(sub.kpi, submitter?.fullName ?? 'An employee', id, sub.employeeId);
    }
    await this.activity.log({
      actorId: user.sub,
      subjectId: user.sub,
      projectId: sub.kpi.projectId,
      type: 'KPI_SUBMITTED',
      summary: `Submitted ${sub.kpi.name}: ${sub.value}`,
      entityType: 'KpiSubmission',
      entityId: id,
      before: { status: sub.status },
      after: { status },
    });
    return updated;
  }

  /** Managers start a review, approve, reject, or request a revision. Rejections need a reason. */
  async review(
    user: AuthUser,
    id: string,
    dto: { decision: 'START_REVIEW' | 'APPROVE' | 'REJECT' | 'REQUEST_REVISION'; approvedValue?: number; reviewNote?: string },
  ) {
    const sub = await this.prisma.kpiSubmission.findUnique({
      where: { id },
      include: { kpi: true, employee: { select: { managerId: true } } },
    });
    if (!sub) throw new NotFoundException('Submission not found');
    // Reviewers: admins, the employee's manager, or the project's managers.
    if (!this.access.can(user, 'kpis.review_all') && sub.employee.managerId !== user.sub) {
      const project = await this.prisma.project.findUnique({
        where: { id: sub.kpi.projectId },
        select: { projectManagerId: true, operationalManagerId: true },
      });
      const isProjectManager = project?.projectManagerId === user.sub || project?.operationalManagerId === user.sub;
      if (!isProjectManager) throw new ForbiddenException("Only this employee's manager or the project's managers can review the report");
    }
    if (sub.employeeId === user.sub && !this.access.can(user, 'kpis.review_all')) {
      throw new ForbiddenException('You cannot review your own submission');
    }
    if (!PENDING_REVIEW.includes(sub.status)) throw new BadRequestException('Only submitted reports can be reviewed');
    if ((dto.decision === 'REJECT' || dto.decision === 'REQUEST_REVISION') && !dto.reviewNote?.trim()) {
      throw new BadRequestException('Give a reason so the employee knows what to correct');
    }

    const map = {
      START_REVIEW: 'UNDER_REVIEW',
      APPROVE: 'APPROVED',
      REJECT: 'REJECTED',
      REQUEST_REVISION: 'REVISION_REQUESTED',
    } as const;
    const status = map[dto.decision];
    if (!status) throw new BadRequestException('Unknown review decision');
    if (dto.approvedValue !== undefined && (Number.isNaN(dto.approvedValue) || dto.approvedValue < 0)) {
      throw new BadRequestException('Approved value must be 0 or more');
    }

    const updated = await this.prisma.kpiSubmission.update({
      where: { id },
      data: {
        status: status as any,
        reviewedById: user.sub,
        reviewedAt: new Date(),
        reviewNote: dto.reviewNote?.trim() || null,
        approvedValue: status === 'APPROVED' ? dto.approvedValue ?? sub.value : sub.approvedValue,
      },
    });

    if (status !== 'UNDER_REVIEW') {
      const verb = { APPROVED: 'approved', REJECTED: 'rejected', REVISION_REQUESTED: 'sent back for revision' }[status];
      await this.activity.notify([sub.employeeId], {
        title: `KPI report ${verb}`,
        body: `${sub.kpi.name}${dto.reviewNote ? ` — ${dto.reviewNote}` : ''}`,
        link: '/kpis',
        type: 'KPI_DECISION',
      });
    }
    await this.activity.log({
      actorId: user.sub,
      subjectId: sub.employeeId,
      projectId: sub.kpi.projectId,
      type: status === 'APPROVED' ? 'KPI_APPROVED' : status === 'REJECTED' ? 'KPI_REJECTED' : 'KPI_REVIEW_UPDATED',
      summary: `${status.replace('_', ' ').toLowerCase()}: ${sub.kpi.name}`,
      entityType: 'KpiSubmission',
      entityId: id,
      before: { status: sub.status, approvedValue: sub.approvedValue },
      after: { status, approvedValue: updated.approvedValue, reviewNote: updated.reviewNote },
    });
    return updated;
  }

  /** Who can see which submissions: everyone with company view, otherwise own, direct reports and managed projects. */
  private async visibilityScope(user: AuthUser): Promise<any | null> {
    if (this.access.hasCompanyView(user)) return null;
    const managed = await this.prisma.project.findMany({
      where: { OR: [{ projectManagerId: user.sub }, { operationalManagerId: user.sub }] },
      select: { id: true },
    });
    const reports = await this.prisma.employee.findMany({ where: { managerId: user.sub }, select: { id: true } });
    return {
      OR: [
        { employeeId: user.sub },
        { employeeId: { in: reports.map((r) => r.id) } },
        { kpi: { projectId: { in: managed.map((m) => m.id) } } },
      ],
    };
  }

  /** Full submission history, paged 50 at a time, with filters for position, employee, KPI, status and dates. */
  async submissionHistory(
    user: AuthUser,
    q: { projectId?: string; position?: string; employeeId?: string; kpiId?: string; status?: string; from?: string; to?: string; page?: number },
  ) {
    const where: any = { AND: [] as any[] };
    if (q.projectId) where.AND.push({ kpi: { projectId: q.projectId } });
    if (q.position) where.AND.push({ kpi: { position: q.position } });
    if (q.employeeId) where.AND.push({ employeeId: q.employeeId });
    if (q.kpiId) where.AND.push({ kpiId: q.kpiId });
    if (q.status) where.AND.push({ status: q.status });
    if (q.from) where.AND.push({ periodStart: { gte: dateOnly(q.from) } });
    if (q.to) where.AND.push({ periodStart: { lte: dateOnly(q.to) } });
    const scope = await this.visibilityScope(user);
    if (scope) where.AND.push(scope);

    const pageSize = 50;
    const page = Math.max(0, Math.floor(Number(q.page) || 0));
    const [items, total] = await this.prisma.$transaction([
      this.prisma.kpiSubmission.findMany({
        where,
        orderBy: [{ periodStart: 'desc' }, { submittedAt: 'desc' }],
        skip: page * pageSize,
        take: pageSize,
        include: {
          kpi: { select: { id: true, name: true, target: true, unit: true, projectId: true, period: true, position: true, project: { select: { name: true } } } },
          employee: { select: { id: true, fullName: true, employeeCode: true, jobTitle: true } },
          reviewedBy: { select: { id: true, fullName: true } },
          evidence: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true } },
        },
      }),
      this.prisma.kpiSubmission.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async listSubmissions(
    user: AuthUser,
    q: { projectId?: string; status?: string; employeeId?: string; kpiId?: string; from?: string; to?: string },
  ) {
    const where: any = { AND: [] as any[] };
    if (q.projectId) where.AND.push({ kpi: { projectId: q.projectId } });
    if (q.status) where.AND.push({ status: q.status });
    if (q.kpiId) where.AND.push({ kpiId: q.kpiId });
    if (q.from) where.AND.push({ periodStart: { gte: dateOnly(q.from) } });
    if (q.to) where.AND.push({ periodEnd: { lte: dateOnly(q.to) } });

    const scope = await this.visibilityScope(user);
    if (scope) where.AND.push(scope);
    if (q.employeeId) where.AND.push({ employeeId: q.employeeId });

    return this.prisma.kpiSubmission.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
      take: 300,
      include: {
        kpi: { select: { id: true, name: true, target: true, unit: true, projectId: true, period: true, project: { select: { name: true } } } },
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        reviewedBy: { select: { id: true, fullName: true } },
        evidence: { select: { id: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true } },
      },
    });
  }
}
