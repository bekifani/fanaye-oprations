import { RequirePermission } from '../common/decorators';
import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, DefaultValuePipe } from '@nestjs/common';
import { IsBoolean, IsEnum, IsIn, IsNumber, IsOptional, IsString, MinLength, Min } from 'class-validator';
import { KpiAggregation, KpiPeriod, MeasurementType } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators';
import { todayKey } from '../common/time';
import { SettingsService } from '../common/settings.service';
import { KpisService } from './kpis.service';

class KpiDefinitionDto {
  @IsString() projectId: string;
  @IsString() @MinLength(2) name: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(MeasurementType) measurementType?: MeasurementType;
  @IsOptional() @IsString() unit?: string;
  @IsNumber() target: number;
  @IsOptional() @IsEnum(KpiPeriod) period?: KpiPeriod;
  @IsOptional() @IsEnum(KpiAggregation) aggregation?: KpiAggregation;
  @IsOptional() @IsNumber() @Min(0.01) weight?: number;
  @IsOptional() @IsNumber() @Min(100) maxContribution?: number;
  @IsOptional() @IsBoolean() requiresEvidence?: boolean;
  @IsOptional() @IsBoolean() requiresApproval?: boolean;
  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsString() assigneeId?: string;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() endDate?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

class UpdateKpiDefinitionDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() unit?: string;
  @IsOptional() @IsNumber() target?: number;
  @IsOptional() @IsEnum(KpiPeriod) period?: KpiPeriod;
  @IsOptional() @IsEnum(KpiAggregation) aggregation?: KpiAggregation;
  @IsOptional() @IsNumber() @Min(0.01) weight?: number;
  @IsOptional() @IsNumber() @Min(100) maxContribution?: number;
  @IsOptional() @IsBoolean() requiresEvidence?: boolean;
  @IsOptional() @IsBoolean() requiresApproval?: boolean;
  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsString() assigneeId?: string;
  @IsOptional() @IsString() endDate?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

class SubmissionDto {
  @IsString() kpiId: string;
  @IsNumber() @Min(0) value: number;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsString() periodDate?: string;
  @IsOptional() @IsBoolean() draft?: boolean;
}

class EditSubmissionDto {
  @IsOptional() @IsNumber() @Min(0) value?: number;
  @IsOptional() @IsString() notes?: string;
}

class ReviewDto {
  @IsIn(['START_REVIEW', 'APPROVE', 'REJECT', 'REQUEST_REVISION'])
  decision: 'START_REVIEW' | 'APPROVE' | 'REJECT' | 'REQUEST_REVISION';
  @IsOptional() @IsNumber() @Min(0) approvedValue?: number;
  @IsOptional() @IsString() reviewNote?: string;
}

@Controller('kpis')
export class KpisController {
  constructor(private svc: KpisService, private settings: SettingsService) {}

  @Get('definitions')
  definitions(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId: string,
    @Query('active') active?: string,
  ) {
    return this.svc.listDefinitions(user, projectId, active === undefined ? undefined : active === 'true');
  }

  @Post('definitions')
  createDefinition(@CurrentUser() user: AuthUser, @Body() dto: KpiDefinitionDto) {
    return this.svc.createDefinition(user, dto);
  }

  @Patch('definitions/:id')
  updateDefinition(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateKpiDefinitionDto) {
    return this.svc.updateDefinition(user, id, dto);
  }

  /** The employee's KPIs for a project in the period containing `date`, with their own reports. */
  @Get('my')
  async my(@CurrentUser() user: AuthUser, @Query('projectId') projectId: string, @Query('date') date?: string) {
    const s = await this.settings.get();
    return this.svc.performance(user.sub, date || todayKey(s.timezoneOffsetMinutes), projectId);
  }

  @Get('performance')
  async performance(
    @CurrentUser() user: AuthUser,
    @Query('employeeId') employeeId?: string,
    @Query('projectId') projectId?: string,
    @Query('date') date?: string,
    @Query('period') period?: string,
  ) {
    const s = await this.settings.get();
    return this.svc.performanceFor(
      user,
      employeeId || user.sub,
      date || todayKey(s.timezoneOffsetMinutes),
      projectId,
      period,
    );
  }

  @Get('history')
  history(
    @CurrentUser() user: AuthUser,
    @Query('employeeId') employeeId?: string,
    @Query('projectId') projectId?: string,
    @Query('weeks', new DefaultValuePipe(8), ParseIntPipe) weeks?: number,
  ) {
    return this.svc.history(user, employeeId || user.sub, Math.min(weeks, 52), projectId);
  }

  @Get('project-summary')
  projectSummary(@CurrentUser() user: AuthUser, @Query('projectId') projectId: string, @Query('date') date?: string) {
    return this.settings.get().then((s) =>
      this.svc.projectSummary(user, projectId, date || todayKey(s.timezoneOffsetMinutes)),
    );
  }

  @Get('submissions')
  submissions(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
    @Query('kpiId') kpiId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.svc.listSubmissions(user, { projectId, status, employeeId, kpiId, from, to });
  }

  @RequirePermission('page.kpi_history')
  @Get('submission-history')
  submissionHistory(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('position') position?: string,
    @Query('employeeId') employeeId?: string,
    @Query('kpiId') kpiId?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
  ) {
    return this.svc.submissionHistory(user, { projectId, position, employeeId, kpiId, status, from, to, page: Number(page) || 0 });
  }

  @Post('submissions')
  create(@CurrentUser() user: AuthUser, @Body() dto: SubmissionDto) {
    return this.svc.createSubmission(user, dto);
  }

  @Patch('submissions/:id')
  edit(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: EditSubmissionDto) {
    return this.svc.editSubmission(user, id, dto);
  }

  @Post('submissions/:id/submit')
  submit(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.submit(user, id);
  }

  @Post('submissions/:id/review')
  review(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReviewDto) {
    return this.svc.review(user, id, dto);
  }
}
