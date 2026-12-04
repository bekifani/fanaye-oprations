import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';
import { SettingsService } from '../common/settings.service';
import { parseOptionalDate, round1, todayKey } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';
import { KpisService } from '../kpis/kpis.service';
import { ChecklistsService } from '../checklists/checklists.service';
import { periodWindow } from '../kpis/kpi-math';

const PROJECT_DATE_FIELDS = ['startDate', 'expectedLaunchDate'];
const PROJECT_FIELDS = [
  'name',
  'description',
  'category',
  'type',
  'status',
  'color',
  'objectives',
  'projectManagerId',
  'operationalManagerId',
  'marketingManagerId',
];

@Injectable()
export class ProjectsService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private activity: ActivityService,
    private settings: SettingsService,
    private kpis: KpisService,
    private checklists: ChecklistsService,
  ) {}

  private projectData(dto: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    for (const k of PROJECT_FIELDS) {
      if (dto[k] !== undefined) out[k] = dto[k] === '' ? null : dto[k];
    }
    for (const k of PROJECT_DATE_FIELDS) {
      if (dto[k] !== undefined) out[k] = parseOptionalDate(dto[k]);
    }
    return out;
  }

  async list(user: AuthUser) {
    const ids = await this.access.visibleProjectIds(user);
    return this.prisma.project.findMany({
      where: ids === null ? {} : { id: { in: ids } },
      orderBy: { name: 'asc' },
      include: {
        projectManager: { select: { id: true, fullName: true } },
        operationalManager: { select: { id: true, fullName: true } },
        marketingManager: { select: { id: true, fullName: true } },
        _count: {
          select: {
            assignments: { where: { active: true } },
            tasks: { where: { status: { notIn: ['DONE', 'SKIPPED'] } } },
          },
        },
      },
    });
  }

  async create(user: AuthUser, dto: Record<string, any>) {
    if (!this.access.can(user, 'projects.create')) {
      throw new ForbiddenException('Only administrators and operations managers can create projects');
    }
    try {
      const project = await this.prisma.project.create({ data: { ...this.projectData(dto), name: dto.name } });
      await this.activity.log({
        actorId: user.sub,
        projectId: project.id,
        type: 'PROJECT_CREATED',
        summary: `Created project ${project.name}`,
        entityType: 'Project',
        entityId: project.id,
        after: { name: project.name, status: project.status, category: project.category },
      });
      return project;
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('A project with this name already exists');
      throw err;
    }
  }

  async get(user: AuthUser, id: string) {
    await this.access.assertView(user, id);
    const p = await this.prisma.project.findUnique({
      where: { id },
      include: {
        projectManager: { select: { id: true, fullName: true, jobTitle: true } },
        operationalManager: { select: { id: true, fullName: true, jobTitle: true } },
        marketingManager: { select: { id: true, fullName: true, jobTitle: true } },
        _count: { select: { assignments: { where: { active: true } }, customers: true } },
      },
    });
    if (!p) throw new NotFoundException('Project not found');
    return p;
  }

  async update(user: AuthUser, id: string, dto: Record<string, any>) {
    await this.access.assertManage(user, id);
    const before = await this.prisma.project.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Project not found');
    try {
      const after = await this.prisma.project.update({ where: { id }, data: this.projectData(dto) });
      await this.activity.log({
        actorId: user.sub,
        projectId: id,
        type: 'PROJECT_UPDATED',
        summary: `Updated project ${after.name}`,
        entityType: 'Project',
        entityId: id,
        before: { status: before.status, projectManagerId: before.projectManagerId, operationalManagerId: before.operationalManagerId },
        after: { status: after.status, projectManagerId: after.projectManagerId, operationalManagerId: after.operationalManagerId },
      });
      return after;
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('A project with this name already exists');
      throw err;
    }
  }

  /** Hard delete is limited to super admins and blocked when KPI history exists. Otherwise archive. */
  async remove(user: AuthUser, id: string) {
    if (!this.access.can(user, 'projects.delete')) throw new ForbiddenException('Only the super administrator can delete projects');
    const project = await this.prisma.project.findUnique({ where: { id } });
    if (!project) throw new NotFoundException('Project not found');
    const kpiHistory = await this.prisma.kpiSubmission.count({ where: { kpi: { projectId: id } } });
    if (kpiHistory > 0) {
      throw new ConflictException('This project has KPI history. Archive it instead to preserve the records.');
    }
    await this.prisma.$transaction([
      this.prisma.activityLog.updateMany({ where: { projectId: id }, data: { projectId: null } }),
      this.prisma.project.delete({ where: { id } }),
    ]);
    await this.activity.log({
      actorId: user.sub,
      type: 'PROJECT_DELETED',
      summary: `Deleted project ${project.name}`,
      entityType: 'Project',
      entityId: id,
    });
    return { ok: true };
  }

  async listTeam(user: AuthUser, projectId: string) {
    await this.access.assertView(user, projectId);
    return this.prisma.projectAssignment.findMany({
      where: { projectId },
      orderBy: [{ active: 'desc' }, { position: 'asc' }],
      include: {
        employee: { select: { id: true, fullName: true, email: true, jobTitle: true, status: true, employeeCode: true } },
      },
    });
  }

  async addAssignment(
    user: AuthUser,
    projectId: string,
    dto: { employeeId: string; position: string; responsibilities?: string; startDate?: string; endDate?: string },
  ) {
    await this.access.assertManage(user, projectId);
    const [employee, project] = await Promise.all([
      this.prisma.employee.findUnique({ where: { id: dto.employeeId } }),
      this.prisma.project.findUnique({ where: { id: projectId } }),
    ]);
    if (!employee) throw new NotFoundException('Employee not found');
    if (!project) throw new NotFoundException('Project not found');

    const position = dto.position.trim();
    const existing = await this.prisma.projectAssignment.findUnique({
      where: { employeeId_projectId_position: { employeeId: dto.employeeId, projectId, position } },
    });
    if (existing?.active) throw new ConflictException('This employee already holds that position on this project');

    const data = {
      responsibilities: dto.responsibilities || null,
      startDate: parseOptionalDate(dto.startDate) ?? new Date(),
      endDate: parseOptionalDate(dto.endDate),
      active: true,
    };
    const assignment = existing
      ? await this.prisma.projectAssignment.update({ where: { id: existing.id }, data })
      : await this.prisma.projectAssignment.create({
          data: { ...data, employeeId: dto.employeeId, projectId, position },
        });

    await this.activity.log({
      actorId: user.sub,
      subjectId: dto.employeeId,
      projectId,
      type: 'PROJECT_ASSIGNMENT_CHANGED',
      summary: `Assigned ${employee.fullName} as ${position} on ${project.name}`,
      entityType: 'ProjectAssignment',
      entityId: assignment.id,
      after: { position, active: true },
    });
    await this.activity.notify([dto.employeeId], {
      title: 'New project assignment',
      body: `${project.name} — ${position}`,
      link: `/projects/${projectId}`,
      type: 'PROJECT_ASSIGNMENT',
    });
    return assignment;
  }

  async updateAssignment(
    user: AuthUser,
    assignmentId: string,
    dto: { position?: string; responsibilities?: string; active?: boolean; endDate?: string },
  ) {
    const a = await this.prisma.projectAssignment.findUnique({
      where: { id: assignmentId },
      include: { project: { select: { name: true } }, employee: { select: { fullName: true } } },
    });
    if (!a) throw new NotFoundException('Assignment not found');
    await this.access.assertManage(user, a.projectId);

    const data: Record<string, any> = {};
    if (dto.position !== undefined) data.position = dto.position.trim();
    if (dto.responsibilities !== undefined) data.responsibilities = dto.responsibilities || null;
    if (dto.active !== undefined) {
      data.active = dto.active;
      if (!dto.active) data.endDate = parseOptionalDate(dto.endDate) ?? new Date();
    }
    if (dto.endDate !== undefined && dto.active === undefined) data.endDate = parseOptionalDate(dto.endDate);

    let updated;
    try {
      updated = await this.prisma.projectAssignment.update({ where: { id: assignmentId }, data });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new ConflictException('This employee already has that position on this project');
      throw err;
    }
    await this.activity.log({
      actorId: user.sub,
      subjectId: a.employeeId,
      projectId: a.projectId,
      type: 'PROJECT_ASSIGNMENT_CHANGED',
      summary: `Updated ${a.employee.fullName}'s assignment on ${a.project.name}`,
      entityType: 'ProjectAssignment',
      entityId: assignmentId,
      before: { position: a.position, active: a.active, responsibilities: a.responsibilities },
      after: { position: updated.position, active: updated.active, responsibilities: updated.responsibilities },
    });
    if (dto.active === false) {
      await this.activity.notify([a.employeeId], {
        title: 'Project assignment ended',
        body: `${a.project.name} — ${a.position}`,
        type: 'PROJECT_ASSIGNMENT',
      });
    }
    return updated;
  }

  /** Operational overview: cards, position performance, health, and the project activity feed. */
  async overview(user: AuthUser, projectId: string) {
    await this.access.assertView(user, projectId);
    const settings = await this.settings.get();
    const tz = settings.timezoneOffsetMinutes;
    const today = todayKey(tz);
    const now = new Date();
    const weekStart = periodWindow('WEEKLY', today).start;
    const monthStart = periodWindow('MONTHLY', today).start;

    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        projectManager: { select: { id: true, fullName: true } },
        operationalManager: { select: { id: true, fullName: true } },
        marketingManager: { select: { id: true, fullName: true } },
      },
    });
    if (!project) throw new NotFoundException('Project not found');

    const assignments = await this.prisma.projectAssignment.findMany({
      where: { projectId, active: true },
      include: { employee: { select: { id: true, fullName: true, status: true, jobTitle: true } } },
    });
    const memberIds = [...new Set(assignments.map((a) => a.employeeId))];
    const activeMemberIds = [
      ...new Set(assignments.filter((a) => a.employee.status === 'ACTIVE' || a.employee.status === 'ON_LEAVE').map((a) => a.employeeId)),
    ];
    const positions = [...new Set(assignments.map((a) => a.position))];

    // Position performance
    const positionRows: any[] = [];
    for (const position of positions) {
      const ids = [...new Set(assignments.filter((a) => a.position === position).map((a) => a.employeeId))];
      let kpiSum = 0;
      let kpiN = 0;
      let completed = 0;
      let applicable = 0;
      for (const id of ids) {
        const perf = await this.kpis.performance(id, today, projectId);
        if (perf.weighted !== null) {
          kpiSum += perf.weighted;
          kpiN++;
        }
        const day = await this.checklists.buildDay(id, projectId, today, position);
        completed += day.summary.completed;
        applicable += day.rows.filter((r) => r.status !== 'NOT_APPLICABLE').length;
      }
      positionRows.push({
        position,
        assigned: ids.length,
        kpiProgress: kpiN ? round1(kpiSum / kpiN) : null,
        dailyCompletion: applicable ? round1((completed / applicable) * 100) : null,
      });
    }

    // Checklist progress today across the whole team
    let teamCompleted = 0;
    let teamApplicable = 0;
    for (const id of memberIds) {
      const day = await this.checklists.buildDay(id, projectId, today);
      teamCompleted += day.summary.completed;
      teamApplicable += day.rows.filter((r) => r.status !== 'NOT_APPLICABLE').length;
    }

    // KPI averages for the team
    const weeklyVals: number[] = [];
    const monthlyVals: number[] = [];
    for (const id of memberIds) {
      const w = await this.kpis.performance(id, today, projectId, 'WEEKLY');
      if (w.weighted !== null) weeklyVals.push(w.weighted);
      const m = await this.kpis.performance(id, today, projectId, 'MONTHLY');
      if (m.weighted !== null) monthlyVals.push(m.weighted);
    }
    const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

    const [tasksCompleted, tasksOverdue, pendingApprovals, clockedInToday, missedThisWeek] = await Promise.all([
      this.prisma.task.count({ where: { projectId, status: 'DONE' } }),
      this.prisma.task.count({ where: { projectId, status: { notIn: ['DONE', 'SKIPPED'] }, dueDate: { lt: now } } }),
      this.prisma.kpiSubmission.count({
        where: { kpi: { projectId }, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
      }),
      this.prisma.attendanceRecord.count({
        where: { employeeId: { in: activeMemberIds }, date: new Date(today + 'T00:00:00Z'), clockIn: { not: null } },
      }),
      this.prisma.checklistCompletion.count({
        where: {
          status: 'MISSED',
          date: { gte: new Date(weekStart + 'T00:00:00Z'), lte: new Date(today + 'T00:00:00Z') },
          checklistItem: { projectId },
        },
      }),
    ]);

    const checklistToday = teamApplicable ? round1((teamCompleted / teamApplicable) * 100) : null;
    const capacity = memberIds.length ? round1((activeMemberIds.length / memberIds.length) * 100) : 0;
    const risks: string[] = [];
    if (project.status === 'AT_RISK') risks.push('Project is marked At Risk');
    if (tasksOverdue > 0) risks.push(`${tasksOverdue} overdue task(s)`);
    if (missedThisWeek > 0) risks.push(`${missedThisWeek} missed checklist item(s) this week`);
    if (pendingApprovals > 0) risks.push(`${pendingApprovals} KPI submission(s) waiting for review`);

    const activity = await this.prisma.activityLog.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { actor: { select: { id: true, fullName: true } } },
    });

    return {
      project,
      today,
      monthStart,
      cards: {
        totalTeam: memberIds.length,
        activeTeam: activeMemberIds.length,
        activeTodayClockedIn: clockedInToday,
        checklistProgressToday: checklistToday,
        weeklyKpiProgress: avg(weeklyVals),
        monthlyKpiAchievement: avg(monthlyVals),
        completedTasks: tasksCompleted,
        overdueTasks: tasksOverdue,
        pendingApprovals,
      },
      positions: positionRows,
      health: {
        overdueResponsibilities: tasksOverdue + missedThisWeek,
        teamCapacityPct: capacity,
        kpiAchievement: avg(monthlyVals),
        risks,
      },
      team: assignments.map((a) => ({
        assignmentId: a.id,
        position: a.position,
        employee: a.employee,
        responsibilities: a.responsibilities,
      })),
      activity,
    };
  }

}
