import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { ChecklistRecurrence, Priority } from '@prisma/client';
import { AuthUser, CurrentUser, RequirePermission } from '../common/decorators';
import { TaskTemplatesService } from './task-templates.service';

class TemplateDto {
  @IsString() projectId: string;
  @IsString() @MinLength(2) title: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(Priority) priority?: Priority;
  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsString() assigneeId?: string;
  @IsOptional() @IsEnum(ChecklistRecurrence) recurrence?: ChecklistRecurrence;
  @IsOptional() @IsString() weekdays?: string;
}

class UpdateTemplateDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(Priority) priority?: Priority;
  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsString() assigneeId?: string;
  @IsOptional() @IsEnum(ChecklistRecurrence) recurrence?: ChecklistRecurrence;
  @IsOptional() @IsString() weekdays?: string;
}

@RequirePermission('page.tasks')
@Controller('task-templates')
export class TaskTemplatesController {
  constructor(private svc: TaskTemplatesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('projectId') projectId?: string) {
    return this.svc.list(user, projectId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: TemplateDto) {
    return this.svc.create(user, dto);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateTemplateDto) {
    return this.svc.update(user, id, dto);
  }

  /** Deactivates the template; existing task instances are kept. */
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.remove(user, id);
  }
}
