import { RequirePermission } from '../common/decorators';
import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { ProjectCategory, ProjectStatus } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators';
import { ProjectsService } from './projects.service';

class CreateProjectDto {
  @IsString() @MinLength(2) name: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(ProjectCategory) category?: ProjectCategory;
  @IsOptional() @IsString() type?: string;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsString() color?: string;
  @IsOptional() @IsString() objectives?: string;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() expectedLaunchDate?: string;
  @IsOptional() @IsString() projectManagerId?: string;
  @IsOptional() @IsString() operationalManagerId?: string;
  @IsOptional() @IsString() marketingManagerId?: string;
}

class UpdateProjectDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(ProjectCategory) category?: ProjectCategory;
  @IsOptional() @IsString() type?: string;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsString() color?: string;
  @IsOptional() @IsString() objectives?: string;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() expectedLaunchDate?: string;
  @IsOptional() @IsString() projectManagerId?: string;
  @IsOptional() @IsString() operationalManagerId?: string;
  @IsOptional() @IsString() marketingManagerId?: string;
}

class AssignmentDto {
  @IsString() employeeId: string;
  @IsString() @MinLength(2) position: string;
  @IsOptional() @IsString() responsibilities?: string;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() endDate?: string;
}

class UpdateAssignmentDto {
  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsString() responsibilities?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsString() endDate?: string;
}

@Controller('projects')
export class ProjectsController {
  constructor(private svc: ProjectsService) {}

  @RequirePermission('page.projects')
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.svc.list(user);
  }

  @RequirePermission('projects.create')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProjectDto) {
    return this.svc.create(user, dto);
  }

  @Patch('assignments/:assignmentId')
  updateAssignment(
    @CurrentUser() user: AuthUser,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: UpdateAssignmentDto,
  ) {
    return this.svc.updateAssignment(user, assignmentId, dto);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.get(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateProjectDto) {
    return this.svc.update(user, id, dto);
  }

  @RequirePermission('projects.delete')
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.remove(user, id);
  }

  @Get(':id/overview')
  overview(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.overview(user, id);
  }

  @Get(':id/team')
  team(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.listTeam(user, id);
  }

  @Post(':id/assignments')
  assign(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: AssignmentDto) {
    return this.svc.addAssignment(user, id, dto);
  }
}
