import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityService } from '../common/activity.service';
import { AuthUser, can } from '../common/decorators';
import { SettingsService, CompanySettings } from '../common/settings.service';
import {
  dateOnly,
  dayKey,
  addDays,
  isValidKey,
  localMinutes,
  minutesBetween,
  parseHHMM,
  saturdayOfWeek,
  todayKey,
  weekdayIso,
  weekdayName,
  WEEKLY_WORKDAY,
} from '../common/time';
import { PrismaService } from '../prisma/prisma.service';


/** Worked time, overtime and lateness for one attendance record. Activity logs are not used here. */
export function recordMetrics(rec: any, s: CompanySettings, now: Date = new Date()) {
  if (!rec?.clockIn) return { workedMinutes: 0, overtimeMinutes: 0, late: rec?.status === 'LATE' };
  const end: Date = rec.clockOut ?? now;
  const openBreak = rec.breakStartedAt && !rec.clockOut ? minutesBetween(rec.breakStartedAt, now) : 0;
  const breakMinutes = rec.breakMinutes + openBreak;
  const worked = Math.max(0, minutesBetween(rec.clockIn, end) - breakMinutes);
  return {
    workedMinutes: worked,
    overtimeMinutes: Math.max(0, worked - s.expectedHoursPerDay * 60),
    late: rec.status === 'LATE',
  };
}

@Injectable()
export class AttendanceService {
  constructor(private prisma: PrismaService, private activity: ActivityService, private settings: SettingsService) {}

  /** Whether a date is a configured working day (weekday and not a holiday). */
  isWorkday(s: CompanySettings, key: string): boolean {
    return s.workingWeekdays.includes(weekdayIso(key)) && !s.holidays.includes(key);
  }

  private async today() {
    const s = await this.settings.get();
    return { s, today: todayKey(s.timezoneOffsetMinutes) };
  }

  private async todayRecord(employeeId: string, key: string) {
    return this.prisma.attendanceRecord.findUnique({
      where: { employeeId_date: { employeeId, date: dateOnly(key) } },
    });
  }

  async status(user: AuthUser) {
    const { s, today } = await this.today();
    const rec = await this.todayRecord(user.sub, today);
    return {
      date: today,
      record: rec,
      clockedIn: !!rec?.clockIn && !rec?.clockOut,
      onBreak: !!rec?.breakStartedAt,
      metrics: recordMetrics(rec, s),
      workday: this.isWorkday(s, today) || weekdayIso(today) === WEEKLY_WORKDAY,
      nowMinutes: localMinutes(new Date(), s.timezoneOffsetMinutes),
      schedule: {
        workStart: s.workStart,
        workEnd: s.workEnd,
        graceMinutes: s.graceMinutes,
        lunchStart: '12:00',
        clockOutReminder: '17:00',
      },
      weekly: {
        weekday: 'Saturday',
        date: saturdayOfWeek(today),
        isToday: weekdayIso(today) === WEEKLY_WORKDAY,
        todayName: weekdayName(today),
      },
    };
  }

  async clockIn(user: AuthUser) {
    const { s, today } = await this.today();
    const now = new Date();
    const existing = await this.todayRecord(user.sub, today);
    if (existing?.clockIn && !existing.clockOut) {
      throw new ConflictException('You are already clocked in');
    }
    // Coming back after a clock-out: keep the first clock-in, count time away as a break.
    if (existing?.clockIn && existing.clockOut) {
      const away = minutesBetween(existing.clockOut, now);
      const rec = await this.prisma.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          clockOut: null,
          breakStartedAt: null,
          breakMinutes: existing.breakMinutes + away,
        },
      });
      await this.activity.log({
        actorId: user.sub,
        subjectId: user.sub,
        type: 'CLOCK_IN',
        summary: 'Clocked in again',
        entityType: 'AttendanceRecord',
        entityId: rec.id,
      });
      return rec;
    }
    const late = localMinutes(now, s.timezoneOffsetMinutes) > parseHHMM(s.workStart) + s.graceMinutes;
    const data = { clockIn: now, status: late ? ('LATE' as const) : ('PRESENT' as const) };
    const rec = existing
      ? await this.prisma.attendanceRecord.update({ where: { id: existing.id }, data })
      : await this.prisma.attendanceRecord.create({ data: { ...data, employeeId: user.sub, date: dateOnly(today) } });
    await this.activity.log({
      actorId: user.sub,
      subjectId: user.sub,
      type: 'CLOCK_IN',
      summary: `Clocked in${late ? ' (late)' : ''}`,
      entityType: 'AttendanceRecord',
      entityId: rec.id,
    });
    return rec;
  }

  async clockOut(user: AuthUser) {
    const { today } = await this.today();
    const rec = await this.todayRecord(user.sub, today);
    if (!rec?.clockIn || rec.clockOut) throw new BadRequestException('Clock in before you clock out');
    const now = new Date();
    let breakMinutes = rec.breakMinutes;
    if (rec.breakStartedAt) breakMinutes += minutesBetween(rec.breakStartedAt, now);
    const updated = await this.prisma.attendanceRecord.update({
      where: { id: rec.id },
      data: { clockOut: now, breakStartedAt: null, breakMinutes },
    });
    await this.activity.log({
      actorId: user.sub,
      subjectId: user.sub,
      type: 'CLOCK_OUT',
      summary: 'Clocked out',
      entityType: 'AttendanceRecord',
      entityId: rec.id,
    });
    return updated;
  }

  async breakStart(user: AuthUser) {
    const { today } = await this.today();
    const rec = await this.todayRecord(user.sub, today);
    if (!rec?.clockIn || rec.clockOut) throw new BadRequestException('Clock in before starting a break');
    if (rec.breakStartedAt) throw new ConflictException('You are already on break');
    return this.prisma.attendanceRecord.update({ where: { id: rec.id }, data: { breakStartedAt: new Date() } });
  }

  async breakEnd(user: AuthUser) {
    const { today } = await this.today();
    const rec = await this.todayRecord(user.sub, today);
    if (!rec?.breakStartedAt) throw new BadRequestException('You are not on a break');
    const now = new Date();
    return this.prisma.attendanceRecord.update({
      where: { id: rec.id },
      data: { breakStartedAt: null, breakMinutes: rec.breakMinutes + minutesBetween(rec.breakStartedAt, now) },
    });
  }

  /** An employee's own records for a date range, with computed metrics. */
  async mine(user: AuthUser, from: string, to: string) {
    return this.list(user, { employeeId: user.sub, from, to });
  }

  async list(user: AuthUser, q: { employeeId?: string; from?: string; to?: string }) {
    const isWorkforce = can(user, 'attendance.view_all');
    if (!isWorkforce && q.employeeId && q.employeeId !== user.sub) {
      throw new ForbiddenException('You can only view your own attendance');
    }
    const employeeId = isWorkforce ? q.employeeId : user.sub;
    const { s, today } = await this.today();
    const from = q.from && isValidKey(q.from) ? q.from : addDays(today, -30);
    const to = q.to && isValidKey(q.to) ? q.to : today;
    const rows = await this.prisma.attendanceRecord.findMany({
      where: {
        ...(employeeId ? { employeeId } : {}),
        date: { gte: dateOnly(from), lte: dateOnly(to) },
      },
      orderBy: [{ date: 'desc' }],
      include: { employee: { select: { id: true, fullName: true, employeeCode: true } }, corrections: { orderBy: { createdAt: 'desc' }, take: 5 } },
    });
    return rows.map((r) => ({ ...r, date: dayKey(r.date), metrics: recordMetrics(r, s) }));
  }

  /**
   * Manager correction with mandatory reason. The before and after values are stored in
   * AttendanceCorrection, so the history is never lost.
   */
  async correct(
    user: AuthUser,
    id: string,
    dto: { clockIn?: string; clockOut?: string; breakMinutes?: number; status?: any; reason: string },
  ) {
    if (!can(user, 'attendance.correct')) throw new ForbiddenException('Only HR or administrators can correct attendance');
    if (!dto.reason || dto.reason.trim().length < 5) throw new BadRequestException('Give a reason of at least 5 characters');
    const rec = await this.prisma.attendanceRecord.findUnique({ where: { id } });
    if (!rec) throw new NotFoundException('Attendance record not found');

    const data: Record<string, any> = {};
    if (dto.clockIn !== undefined) data.clockIn = dto.clockIn ? new Date(dto.clockIn) : null;
    if (dto.clockOut !== undefined) data.clockOut = dto.clockOut ? new Date(dto.clockOut) : null;
    if (dto.breakMinutes !== undefined) data.breakMinutes = dto.breakMinutes;
    if (dto.status !== undefined) data.status = dto.status;
    const nextIn = data.clockIn !== undefined ? data.clockIn : rec.clockIn;
    const nextOut = data.clockOut !== undefined ? data.clockOut : rec.clockOut;
    if (nextIn && nextOut && nextOut < nextIn) throw new BadRequestException('Clock-out cannot be before clock-in');

    const snapshot = (r: any) => ({
      clockIn: r.clockIn,
      clockOut: r.clockOut,
      breakMinutes: r.breakMinutes,
      status: r.status,
    });
    const [updated] = await this.prisma.$transaction([
      this.prisma.attendanceRecord.update({ where: { id }, data }),
      this.prisma.attendanceCorrection.create({
        data: {
          recordId: id,
          changedById: user.sub,
          reason: dto.reason.trim(),
          before: snapshot(rec) as any,
          after: snapshot({ ...rec, ...data }) as any,
        },
      }),
    ]);
    await this.activity.log({
      actorId: user.sub,
      subjectId: rec.employeeId,
      type: 'AUDIT_ATTENDANCE_CORRECTED',
      summary: `Corrected attendance for ${dayKey(rec.date)}: ${dto.reason.trim()}`,
      entityType: 'AttendanceRecord',
      entityId: id,
      before: snapshot(rec),
      after: snapshot(updated),
    });
    return updated;
  }

  /** Per-employee attendance for a range: worked hours, overtime, late arrivals, absences, attendance %. */
  async summary(user: AuthUser, from: string, to: string, employeeId?: string) {
    if (!isValidKey(from) || !isValidKey(to)) throw new BadRequestException('Dates must be YYYY-MM-DD');
    const isWorkforce = can(user, 'attendance.view_all');
    if (!isWorkforce && employeeId !== user.sub) throw new ForbiddenException('You can only view your own summary');
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const end = to > today ? today : to;

    // Working days up to today, within the range
    const workdays: string[] = [];
    for (let d = from; d <= end; d = addDays(d, 1)) if (this.isWorkday(s, d)) workdays.push(d);
    const expectedMinutesPerDay = s.expectedHoursPerDay * 60;

    const employees = await this.prisma.employee.findMany({
      where: employeeId ? { id: employeeId } : { status: { in: ['ACTIVE', 'ON_LEAVE'] } },
      select: { id: true, fullName: true, employeeCode: true },
      orderBy: { fullName: 'asc' },
    });
    const ids = employees.map((e) => e.id);
    const [records, leaves] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: { employeeId: { in: ids }, date: { gte: dateOnly(from), lte: dateOnly(end) } },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          employeeId: { in: ids },
          status: 'APPROVED',
          startDate: { lte: dateOnly(end) },
          endDate: { gte: dateOnly(from) },
        },
      }),
    ]);

    return employees.map((emp) => {
      const mine = records.filter((r) => r.employeeId === emp.id);
      const byDay = new Map(mine.map((r) => [dayKey(r.date), r]));
      const onLeave = new Set<string>();
      for (const l of leaves.filter((x) => x.employeeId === emp.id)) {
        for (let d = dayKey(l.startDate); d <= dayKey(l.endDate); d = addDays(d, 1)) onLeave.add(d);
      }
      let worked = 0;
      let overtime = 0;
      let late = 0;
      let present = 0;
      let absent = 0;
      for (const d of workdays) {
        const rec = byDay.get(d);
        if (rec?.clockIn) {
          present++;
          const m = recordMetrics(rec, s);
          worked += m.workedMinutes;
          overtime += m.overtimeMinutes;
          if (m.late) late++;
        } else if (!onLeave.has(d)) {
          absent++;
        }
      }
      const expectedMinutes = workdays.length * expectedMinutesPerDay;
      const counted = present + absent;
      return {
        employee: emp,
        workdays: workdays.length,
        presentDays: present,
        absentDays: absent,
        lateArrivals: late,
        leaveDays: workdays.filter((d) => onLeave.has(d)).length,
        workedHours: Math.round((worked / 60) * 10) / 10,
        expectedHours: Math.round((expectedMinutes / 60) * 10) / 10,
        overtimeHours: Math.round((overtime / 60) * 10) / 10,
        attendancePct: counted ? Math.round((present / counted) * 100) : null,
      };
    });
  }
}
