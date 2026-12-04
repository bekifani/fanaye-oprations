import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface CompanySettings {
  companyName: string;
  /** Company timezone as minutes offset from UTC (Ethiopia = 180). */
  timezoneOffsetMinutes: number;
  workStart: string; // HH:mm local
  workEnd: string; // HH:mm local
  graceMinutes: number; // lateness tolerance
  expectedHoursPerDay: number;
  workingWeekdays: number[]; // 1 = Monday ... 7 = Sunday
  holidays: string[]; // YYYY-MM-DD
  renewalReminderDays: number[]; // days before renewal to remind
  kpiMaxContribution: number; // default cap (%) for one KPI's contribution
  leaveAllowance: Record<string, number>; // days per year by leave type
}

export const DEFAULT_SETTINGS: CompanySettings = {
  companyName: 'Our Company',
  timezoneOffsetMinutes: 180,
  workStart: '08:30',
  workEnd: '17:30',
  graceMinutes: 10,
  expectedHoursPerDay: 8,
  workingWeekdays: [1, 2, 3, 4, 5],
  holidays: [],
  renewalReminderDays: [30, 14, 7, 3, 0],
  kpiMaxContribution: 150,
  leaveAllowance: { ANNUAL: 21, SICK: 10, EMERGENCY: 3 },
};

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) {}

  async get(): Promise<CompanySettings> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'company' } });
    return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<CompanySettings>) ?? {}) };
  }

  async update(patch: Partial<CompanySettings>): Promise<CompanySettings> {
    const next = { ...(await this.get()), ...patch };
    await this.prisma.setting.upsert({
      where: { key: 'company' },
      create: { key: 'company', value: next as any },
      update: { value: next as any },
    });
    return next;
  }
}
