import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { addDays, todayKey, weekdayIso } from '../common/time';
import { SettingsService } from '../common/settings.service';
import { ChecklistsService } from './checklists.service';

/**
 * Runs every minute and fires the checklist reset once, at the first tick after local midnight.
 * Daily items roll over every night; weekly items close Sunday midnight after Saturday.
 * The guard makes it idempotent even if the process restarts.
 */
@Injectable()
export class ChecklistsScheduler {
  private readonly logger = new Logger(ChecklistsScheduler.name);
  private lastRun = '';

  constructor(
    private readonly svc: ChecklistsService,
    private readonly settings: SettingsService,
  ) {}

  @Cron('* * * * *')
  async midnightReset() {
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    if (this.lastRun === today) return;

    // The day that just ended, and whether Saturday's weekly work should close (Sunday midnight).
    const yesterday = addDays(today, -1);
    const weekly = weekdayIso(today) === 7 && weekdayIso(yesterday) === 6;
    this.lastRun = today;

    const daily = await this.svc.resetAllChecklists({ day: yesterday, weekly: false });
    const week = weekly ? await this.svc.resetAllChecklists({ day: yesterday, weekly: true }) : null;
    this.logger.log(
      `Checklist reset for ${today}: daily missed=${daily.markedMissed} closed=${daily.closed}` +
        (week ? ` · weekly missed=${week.markedMissed}` : ''),
    );
  }
}
