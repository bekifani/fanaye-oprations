import { BadRequestException, Injectable } from '@nestjs/common';
import { dateOnly, saturdayOfWeek, todayKey, weekdayIso, weekdayName, WEEKLY_WORKDAY } from './time';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from './settings.service';

/** Whether the signed-in employee is on shift today, and which day of the operating week it is. */
@Injectable()
export class ClockService {
  constructor(
    private prisma: PrismaService,
    private settings: SettingsService,
  ) {}

  async session(employeeId: string) {
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const rec = await this.prisma.attendanceRecord.findUnique({
      where: { employeeId_date: { employeeId, date: dateOnly(today) } },
    });
    const weeklyDate = saturdayOfWeek(today);
    return {
      date: today,
      weekday: weekdayName(today),
      clockedIn: !!rec?.clockIn && !rec?.clockOut,
      clockedOut: !!rec?.clockOut,
      weeklyWorkday: WEEKLY_WORKDAY,
      weeklyDate,
      isWeeklyDay: weekdayIso(today) === WEEKLY_WORKDAY,
    };
  }

  /** Employees must clock in before they progress their own work. Managers recording for someone else skip this. */
  async assertClockedIn(employeeId: string) {
    const sess = await this.session(employeeId);
    if (!sess.clockedIn) {
      throw new BadRequestException('Clock in before you start or progress work');
    }
  }
}
