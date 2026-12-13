import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { EmploymentStatus, GlobalRole } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators';
import { EmployeesService } from './employees.service';

class CreateEmployeeDto {
  @IsString()
  @MinLength(2)
  fullName: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsOptional() @IsString() employeeCode?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() jobTitle?: string;
  @IsOptional() @IsString() employmentType?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() managerId?: string;
  @IsOptional() @IsString() emergencyContact?: string;
  @IsOptional() @IsString() joinedAt?: string;
  @IsOptional() @IsEnum(GlobalRole) role?: GlobalRole;
  @IsOptional() @IsEnum(EmploymentStatus) status?: EmploymentStatus;
}

class UpdateEmployeeDto {
  @IsOptional() @IsString() @MinLength(2) fullName?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MinLength(8) password?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() jobTitle?: string;
  @IsOptional() @IsString() employmentType?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() managerId?: string;
  @IsOptional() @IsString() emergencyContact?: string;
  @IsOptional() @IsString() joinedAt?: string;
  @IsOptional() @IsEnum(GlobalRole) role?: GlobalRole;
  @IsOptional() @IsEnum(EmploymentStatus) status?: EmploymentStatus;
}

class SelfUpdateDto {
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() emergencyContact?: string;
}

class ResetPasswordDto {
  @IsString()
  @MinLength(8)
  password: string;
}

class CreateDepartmentDto {
  @IsString()
  @MinLength(2)
  name: string;
}

@Controller('employees')
export class EmployeesController {
  constructor(private svc: EmployeesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('departmentId') departmentId?: string,
    @Query('projectId') projectId?: string,
    @Query('search') search?: string,
  ) {
    return this.svc.list(user, { status, departmentId, projectId, search });
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.svc.get(user, user.sub);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: SelfUpdateDto) {
    return this.svc.updateSelf(user.sub, dto);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateEmployeeDto) {
    return this.svc.create(user, dto);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.get(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateEmployeeDto) {
    return this.svc.update(user, id, dto);
  }

  @Get(':id/sessions')
  sessions(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.sessions(user, id);
  }

  @Post(':id/sessions/revoke')
  revokeSessions(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.revokeSessions(user, id);
  }

  @Post(':id/reset-password')
  resetPassword(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.svc.resetPassword(user, id, dto.password);
  }

  @Get(':id/timeline')
  timeline(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.timeline(user, id);
  }
}

@Controller('departments')
export class DepartmentsController {
  constructor(private svc: EmployeesService) {}

  @Get()
  list() {
    return this.svc.listDepartments();
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateDepartmentDto) {
    return this.svc.createDepartment(user, dto.name);
  }
}
