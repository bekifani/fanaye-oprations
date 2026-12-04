import { RequirePermission } from '../common/decorators';
import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { Priority, TaskStatus } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators';
import { TasksService } from './tasks.service';

class CreateTaskDto {
  @IsString() projectId: string;
  @IsString() @MinLength(2) title: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(Priority) priority?: Priority;
  @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsString() dueDate?: string;
  @IsOptional() @IsString() assigneeId?: string;
  @IsOptional() @IsString() parentId?: string;
}

class UpdateTaskDto {
  @IsOptional() @IsString() @MinLength(2) title?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(Priority) priority?: Priority;
  @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsString() dueDate?: string;
  @IsOptional() @IsString() assigneeId?: string;
}

class CommentDto {
  @IsString() @MinLength(1) body: string;
}

@RequirePermission('page.tasks')
@Controller('tasks')
export class TasksController {
  constructor(private svc: TasksService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('assigneeId') assigneeId?: string,
    @Query('status') status?: string,
    @Query('mine') mine?: string,
    @Query('overdue') overdue?: string,
    @Query('dueOn') dueOn?: string,
  ) {
    return this.svc.list(user, {
      projectId,
      assigneeId,
      status,
      mine: mine === 'true',
      overdue: overdue === 'true',
      dueOn: dueOn || undefined,
    });
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTaskDto) {
    return this.svc.create(user, dto);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.get(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateTaskDto) {
    return this.svc.update(user, id, dto);
  }

  @Post(':id/comments')
  comment(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CommentDto) {
    return this.svc.comment(user, id, dto.body);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.remove(user, id);
  }
}
