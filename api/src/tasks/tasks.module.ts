import { Module } from '@nestjs/common';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { TaskTemplatesController } from './task-templates.controller';
import { TaskTemplatesService } from './task-templates.service';

@Module({
  controllers: [TasksController, TaskTemplatesController],
  providers: [TasksService, TaskTemplatesService],
  exports: [TasksService, TaskTemplatesService],
})
export class TasksModule {}
