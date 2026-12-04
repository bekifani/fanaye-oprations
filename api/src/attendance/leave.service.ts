import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityService } from '../common/activity.service';
import { AuthUser, can } from '../common/decorators';
import { SettingsService } from '../common/settings.service';
import { dateOnly, dayKey, daysBetween, isValidKey, todayKey } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';


@Injectable()
export class LeaveService {
  constructor(private prisma: PrismaService, private activity: ActivityService, private settings: SettingsService) {}

  async create(user: AuthUser, dto: { leaveType: string; startDate: string; endDate: string; reason?: string }) {
    if (!isValidKey(dto.startDate) || !isValidKey(dto.endDate)) throw new BadRequestException('Dates must be YYYY-MM-DD');
    if (dto.endDate < dto.startDate) throw new BadRequestException('End date cannot be before start date');
    const leave = await this.prisma.leaveRequest.create({
      data: {
        employeeId: user.sub,
        leaveType: dto.leaveType.trim().toUpperCase(),
        startDate: dateOnly(dto.startDate),
        endDate: dateOnly(dto.endDate),
        reason: dto.reason || null,
        status: 'PENDING',
      },
      include: { employee: { select: { fullName: true } } },
    });
    const hr = await this.prisma.employee.findMany({
      where: { role: { in: ['HR_MANAGER', 'ADMIN', 'SUPER_ADMIN'] }, status: 'ACTIVE' },
      select: { id: true },
    });
    await this.activity.notify(
      hr.map((h) => h.id),
      {
        title: 'Leave request',
        body: `${leave.employee.fullName}: ${leave.leaveType} ${dto.startDate} → ${dto.endDate}`,
        link: '/hr/leave',
        type: 'LEAVE_REQUEST',
      },
    );
    await this.activity.log({
      actorId: user.sub,
      subjectId: user.sub,
      type: 'LEAVE_REQUESTED',
      summary: `Requested ${leave.leaveType.toLowerCase()} leave ${dto.startDate} → ${dto.endDate}`,
      entityType: 'LeaveRequest',
      entityId: leave.id,
    });
    return leave;
  }

  /** HR sees all requests; everyone else sees their own. */
  async list(user: AuthUser, q: { status?: string; employeeId?: string }) {
    const canSeeAll = can(user, 'leave.view_all');
    if (!canSeeAll && q.employeeId && q.employeeId !== user.sub) {
      throw new ForbiddenException('You can only view your own leave requests');
    }
    const employeeId = canSeeAll ? q.employeeId : user.sub;
    return this.prisma.leaveRequest.findMany({
      where: {
        ...(employeeId ? { employeeId } : {}),
        ...(q.status ? { status: q.status as any } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
        decidedBy: { select: { id: true, fullName: true } },
      },
    });
  }

  /** Approved and pending leave overlapping a range, for availability. Reasons are not included. */
  async calendar(from: string, to: string) {
    if (!isValidKey(from) || !isValidKey(to)) throw new BadRequestException('Dates must be YYYY-MM-DD');
    return this.prisma.leaveRequest.findMany({
      where: {
        status: { in: ['APPROVED', 'PENDING'] },
        startDate: { lte: dateOnly(to) },
        endDate: { gte: dateOnly(from) },
      },
      orderBy: { startDate: 'asc' },
      select: {
        id: true,
        leaveType: true,
        startDate: true,
        endDate: true,
        status: true,
        employee: { select: { id: true, fullName: true, jobTitle: true } },
      },
    });
  }

  async decide(user: AuthUser, id: string, dto: { decision: 'APPROVE' | 'REJECT'; note?: string }) {
    if (!can(user, 'leave.decide')) throw new ForbiddenException('Only HR can approve or reject leave');
    const leave = await this.prisma.leaveRequest.findUnique({ where: { id } });
    if (!leave) throw new NotFoundException('Leave request not found');
    if (leave.status !== 'PENDING') throw new BadRequestException('This request has already been decided');
    if (dto.decision === 'REJECT' && !dto.note?.trim()) throw new BadRequestException('Give a reason for rejecting leave');
    const status = dto.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: { status, decidedById: user.sub, decisionNote: dto.note?.trim() || null },
    });
    await this.activity.notify([leave.employeeId], {
      title: `Leave request ${status.toLowerCase()}`,
      body: dto.note || undefined,
      link: '/hr/leave',
      type: 'LEAVE_DECISION',
    });
    await this.activity.log({
      actorId: user.sub,
      subjectId: leave.employeeId,
      type: status === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      summary: `Leave ${status.toLowerCase()} (${dayKey(leave.startDate)} → ${dayKey(leave.endDate)})`,
      entityType: 'LeaveRequest',
      entityId: id,
      before: { status: leave.status },
      after: { status },
    });
    return updated;
  }

  async cancel(user: AuthUser, id: string) {
    const leave = await this.prisma.leaveRequest.findUnique({ where: { id } });
    if (!leave) throw new NotFoundException('Leave request not found');
    if (leave.employeeId !== user.sub) throw new ForbiddenException('You can only cancel your own requests');
    if (leave.status !== 'PENDING') throw new BadRequestException('Only pending requests can be cancelled');
    return this.prisma.leaveRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
  }

  /** Days used and remaining per leave type for a calendar year (inclusive calendar days). */
  async balance(user: AuthUser, employeeId?: string, year?: number) {
    const target = employeeId || user.sub;
    if (target !== user.sub && !can(user, 'leave.view_all')) {
      throw new ForbiddenException('You can only view your own leave balance');
    }
    const s = await this.settings.get();
    const y = year || Number(todayKey(s.timezoneOffsetMinutes).slice(0, 4));
    const approved = await this.prisma.leaveRequest.findMany({
      where: {
        employeeId: target,
        status: 'APPROVED',
        startDate: { lte: dateOnly(`${y}-12-31`) },
        endDate: { gte: dateOnly(`${y}-01-01`) },
      },
    });
    const types = Object.keys(s.leaveAllowance);
    return types.map((type) => {
      const used = approved
        .filter((l) => l.leaveType === type)
        .reduce((sum, l) => {
          const from = dayKey(l.startDate) < `${y}-01-01` ? `${y}-01-01` : dayKey(l.startDate);
          const to = dayKey(l.endDate) > `${y}-12-31` ? `${y}-12-31` : dayKey(l.endDate);
          return sum + Math.max(0, daysBetween(from, to) + 1);
        }, 0);
      const allowance = s.leaveAllowance[type];
      return { type, year: y, allowance, used, remaining: Math.max(0, allowance - used) };
    });
  }
}
