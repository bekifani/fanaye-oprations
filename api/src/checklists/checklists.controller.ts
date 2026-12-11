import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { ChecklistRecurrence, Priority } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators';
import { addDays, todayKey, weekdayIso } from '../common/time';
import { ChecklistsService } from './checklists.service';

class ChecklistItemDto {
  @IsString() projectId: string;
  @IsString() @MinLength(2) position: string;
  @IsString() @MinLength(2) title: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() instructions?: string;
  @IsOptional() @IsEnum(Priority) priority?: Priority;
  @IsOptional() @IsString() dueTime?: string;
  @IsOptional() @IsEnum(ChecklistRecurrence) recurrence?: ChecklistRecurrence;
  @IsOptional() @IsString() weekdays?: string;
  @IsOptional() @IsBoolean() requiresEvidence?: boolean;
  @IsOptional() @IsString() assigneeId?: string;
}

class UpdateChecklistItemDto {
  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() instructions?: string;
  @IsOptional() @IsEnum(Priority) priority?: Priority;
  @IsOptional() @IsString() dueTime?: string;
  @IsOptional() @IsEnum(ChecklistRecurrence) recurrence?: ChecklistRecurrence;
  @IsOptional() @IsString() weekdays?: string;
  @IsOptional() @IsBoolean() requiresEvidence?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsString() assigneeId?: string;
}

class CompletionDto {
  @IsString() checklistItemId: string;
  @IsOptional() @IsString() employeeId?: string;
  @IsString() date: string;
  @IsIn(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED', 'NOT_APPLICABLE', 'MISSED'])
  status: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsString() missedReason?: string;
}

class CopyTemplateDto {
  @IsString() fromProjectId: string;
  @IsString() toProjectId: string;
}

@Controller('checklists')
export class ChecklistsController {
  constructor(private svc: ChecklistsService) {}

  @Get('items')
  items(@CurrentUser() user: AuthUser, @Query('projectId') projectId: string, @Query('position') position?: string) {
    return this.svc.listItems(user, projectId, position);
  }

  @Post('items')
  createItem(@CurrentUser() user: AuthUser, @Body() dto: ChecklistItemDto) {
    return this.svc.createItem(user, dto);
  }

  @Patch('items/:id')
  updateItem(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateChecklistItemDto) {
    return this.svc.updateItem(user, id, dto);
  }

  @Delete('items/:id')
  deactivate(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.deactivateItem(user, id);
  }

  @Post('templates/copy')
  copy(@CurrentUser() user: AuthUser, @Body() dto: CopyTemplateDto) {
    return this.svc.copyTemplate(user, dto.fromProjectId, dto.toProjectId);
  }

  @Get('my')
  myDay(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId: string,
    @Query('date') date?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.svc.myDay(user, projectId, date, employeeId);
  }

  @Post('completions')
  record(@CurrentUser() user: AuthUser, @Body() dto: CompletionDto) {
    return this.svc.recordCompletion(user, dto);
  }

  @Get('matrix')
  matrix(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId: string,
    @Query('employeeId') employeeId: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('view') view?: string,
  ) {
    return this.svc.matrix(user, { projectId, employeeId, from, to, view });
  }

  @Get('compliance')
  compliance(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    return this.svc.compliance(user, projectId, from, to);
  }

  /** Company roles: run the midnight reset now (backfills or testing). */
  @Post('reset')
  async reset(@CurrentUser() user: AuthUser) {
    if (!this.svc.hasCompanyView(user)) throw new ForbiddenException('Only company roles can run the reset');
    const s = await this.svc.companySettings();
    const today = todayKey(s.timezoneOffsetMinutes);
    const yesterday = addDays(today, -1);
    const daily = await this.svc.resetAllChecklists({ day: yesterday, weekly: false });
    const weekly = weekdayIso(today) === 1 ? await this.svc.resetAllChecklists({ day: yesterday, weekly: true }) : null;
    return { day: yesterday, daily, weekly };
  }
}
