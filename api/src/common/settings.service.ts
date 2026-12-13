import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type TaskBoardColumn = {
  key: string;
  name: string;
  /** Built-in status columns cannot be deleted. */
  system?: boolean;
  hidden?: boolean;
};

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
  taskBoardColumns: TaskBoardColumn[];
}

export const DEFAULT_BOARD_COLUMNS: TaskBoardColumn[] = [
  { key: 'NOT_STARTED', name: 'Not started', system: true },
  { key: 'IN_PROGRESS', name: 'In progress', system: true },
  { key: 'BLOCKED', name: 'Blocked', system: true },
  { key: 'DONE', name: 'Done', system: true },
  { key: 'SKIPPED', name: 'Skipped', system: true },
];

export const DEFAULT_SETTINGS: CompanySettings = {
  companyName: 'Our Company',
  timezoneOffsetMinutes: 180,
  workStart: '08:30',
  workEnd: '17:30',
  graceMinutes: 10,
  expectedHoursPerDay: 8,
  workingWeekdays: [1, 2, 3, 4, 5, 6],
  holidays: [],
  renewalReminderDays: [30, 14, 7, 3, 0],
  kpiMaxContribution: 150,
  leaveAllowance: { ANNUAL: 21, SICK: 10, EMERGENCY: 3 },
  taskBoardColumns: DEFAULT_BOARD_COLUMNS,
};

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) {}

  async get(): Promise<CompanySettings> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'company' } });
    const merged = { ...DEFAULT_SETTINGS, ...((row?.value as Partial<CompanySettings>) ?? {}) };
    // Saturday is weekly work day, so daily items and clock-in apply that day as well.
    if (!merged.workingWeekdays.includes(6)) {
      merged.workingWeekdays = [...merged.workingWeekdays, 6].sort((a, b) => a - b);
    }
    if (!Array.isArray(merged.taskBoardColumns) || merged.taskBoardColumns.length === 0) {
      merged.taskBoardColumns = DEFAULT_BOARD_COLUMNS;
    } else {
      // Keep the five system columns present even if an older settings row omitted them.
      const byKey = new Map(merged.taskBoardColumns.map((c) => [c.key, c]));
      for (const sys of DEFAULT_BOARD_COLUMNS) {
        if (!byKey.has(sys.key)) merged.taskBoardColumns.push(sys);
        else byKey.get(sys.key)!.system = true;
      }
    }
    return merged;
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
