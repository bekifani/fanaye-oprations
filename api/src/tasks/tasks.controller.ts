import { RequirePermission } from '../common/decorators';
import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { IsArray, IsBoolean, IsEnum, IsOptional, IsString, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { Priority, TaskStatus } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators';
import { TasksService } from './tasks.service';

class CreateTaskDto {
  @IsString() projectId: string;
  @IsString() @MinLength(2) title: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsEnum(Priority) priority?: Priority;
  @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @IsOptional() @IsString() boardLane?: string | null;
  @IsOptional() @IsString() coverColor?: string | null;
  @IsOptional() @IsString() coverUrl?: string | null;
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
  @IsOptional() @IsString() boardLane?: string | null;
  @IsOptional() @IsString() coverColor?: string | null;
  @IsOptional() @IsString() coverUrl?: string | null;
  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsString() dueDate?: string;
  @IsOptional() @IsString() assigneeId?: string;
}

class CommentDto {
  @IsString() @MinLength(1) body: string;
}

class BoardColumnDto {
  @IsString() key: string;
  @IsString() @MinLength(1) name: string;
  @IsOptional() @IsBoolean() system?: boolean;
  @IsOptional() @IsBoolean() hidden?: boolean;
}

class PutBoardColumnsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BoardColumnDto)
  columns: BoardColumnDto[];
}

class CreateBoardColumnDto {
  @IsString() @MinLength(1) name: string;
}

class RenameBoardColumnDto {
  @IsString() @MinLength(1) name: string;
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

  @Get('board-columns')
  boardColumns() {
    return this.svc.listBoardColumns();
  }

  @Put('board-columns')
  putBoardColumns(@CurrentUser() user: AuthUser, @Body() dto: PutBoardColumnsDto) {
    return this.svc.putBoardColumns(user, dto.columns);
  }

  @Post('board-columns')
  createBoardColumn(@CurrentUser() user: AuthUser, @Body() dto: CreateBoardColumnDto) {
    return this.svc.createBoardColumn(user, dto.name);
  }

  @Patch('board-columns/:key')
  renameBoardColumn(@CurrentUser() user: AuthUser, @Param('key') key: string, @Body() dto: RenameBoardColumnDto) {
    return this.svc.renameBoardColumn(user, key, dto.name);
  }

  @Delete('board-columns/:key')
  removeBoardColumn(@CurrentUser() user: AuthUser, @Param('key') key: string) {
    return this.svc.removeBoardColumn(user, key);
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
