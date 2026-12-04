import { RequirePermission } from '../common/decorators';
import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsIn, IsNumber, IsOptional, IsString, MinLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/decorators';
import { AttendanceService } from './attendance.service';
import { LeaveService } from './leave.service';

class CorrectionDto {
  @IsOptional() @IsString() clockIn?: string;
  @IsOptional() @IsString() clockOut?: string;
  @IsOptional() @IsNumber() breakMinutes?: number;
  @IsOptional() @IsIn(['PRESENT', 'LATE', 'ABSENT', 'ON_LEAVE', 'HOLIDAY']) status?: string;
  @IsString() @MinLength(5) reason: string;
}

class LeaveDto {
  @IsString() @MinLength(2) leaveType: string;
  @IsString() startDate: string;
  @IsString() endDate: string;
  @IsOptional() @IsString() reason?: string;
}

class LeaveDecisionDto {
  @IsIn(['APPROVE', 'REJECT']) decision: 'APPROVE' | 'REJECT';
  @IsOptional() @IsString() note?: string;
}

@RequirePermission('page.attendance')
@Controller('attendance')
export class AttendanceController {
  constructor(private svc: AttendanceService) {}

  @Get('status')
  status(@CurrentUser() user: AuthUser) {
    return this.svc.status(user);
  }

  @Post('clock-in')
  clockIn(@CurrentUser() user: AuthUser) {
    return this.svc.clockIn(user);
  }

  @Post('clock-out')
  clockOut(@CurrentUser() user: AuthUser) {
    return this.svc.clockOut(user);
  }

  @Post('break/start')
  breakStart(@CurrentUser() user: AuthUser) {
    return this.svc.breakStart(user);
  }

  @Post('break/end')
  breakEnd(@CurrentUser() user: AuthUser) {
    return this.svc.breakEnd(user);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser, @Query('from') from: string, @Query('to') to: string) {
    return this.svc.mine(user, from, to);
  }

  @Get('records')
  list(
    @CurrentUser() user: AuthUser,
    @Query('employeeId') employeeId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.svc.list(user, { employeeId, from, to });
  }

  @Get('summary')
  summary(
    @CurrentUser() user: AuthUser,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.svc.summary(user, from, to, employeeId);
  }

  @Patch('records/:id/correct')
  correct(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CorrectionDto) {
    return this.svc.correct(user, id, dto as any);
  }
}

@RequirePermission('page.leave')
@Controller('leave')
export class LeaveController {
  constructor(private svc: LeaveService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: LeaveDto) {
    return this.svc.create(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('status') status?: string, @Query('employeeId') employeeId?: string) {
    return this.svc.list(user, { status, employeeId });
  }

  @Get('calendar')
  calendar(@Query('from') from: string, @Query('to') to: string) {
    return this.svc.calendar(from, to);
  }

  @Get('balance')
  balance(@CurrentUser() user: AuthUser, @Query('employeeId') employeeId?: string, @Query('year') year?: string) {
    return this.svc.balance(user, employeeId, year ? Number(year) : undefined);
  }

  @Patch(':id/decision')
  decide(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: LeaveDecisionDto) {
    return this.svc.decide(user, id, dto);
  }

  @Patch(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.cancel(user, id);
  }
}
