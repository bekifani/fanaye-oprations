import { RequirePermission } from '../common/decorators';
import { Body, Controller, ForbiddenException, Get, Put } from '@nestjs/common';
import { IsArray, IsInt, IsNumber, IsObject, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { AccessService } from '../common/access.service';
import { AuthUser, CurrentUser } from '../common/decorators';
import { SettingsService } from '../common/settings.service';
import { ActivityService } from '../common/activity.service';

class UpdateSettingsDto {
  @IsOptional() @IsString() companyName?: string;
  @IsOptional() @IsInt() @Min(-720) @Max(720) timezoneOffsetMinutes?: number;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) workStart?: string;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) workEnd?: string;
  @IsOptional() @IsInt() @Min(0) @Max(120) graceMinutes?: number;
  @IsOptional() @IsNumber() @Min(1) @Max(24) expectedHoursPerDay?: number;
  @IsOptional() @IsArray() workingWeekdays?: number[];
  @IsOptional() @IsArray() holidays?: string[];
  @IsOptional() @IsArray() renewalReminderDays?: number[];
  @IsOptional() @IsNumber() @Min(100) kpiMaxContribution?: number;
  @IsOptional() @IsObject() leaveAllowance?: Record<string, number>;
}

@Controller('settings')
export class SettingsController {
  constructor(private settings: SettingsService, private access: AccessService, private activity: ActivityService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  @RequirePermission('settings.manage')
  @Put()
  async update(@CurrentUser() user: AuthUser, @Body() dto: UpdateSettingsDto) {
    if (!this.access.can(user, 'settings.manage')) throw new ForbiddenException('You do not have permission to change company settings');
    const before = await this.settings.get();
    const after = await this.settings.update(dto as any);
    await this.activity.log({
      actorId: user.sub,
      type: 'SETTINGS_UPDATED',
      summary: 'Updated company settings',
      entityType: 'Setting',
      entityId: 'company',
      before,
      after,
    });
    return after;
  }
}
