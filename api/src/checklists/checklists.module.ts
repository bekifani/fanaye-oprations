import { Module } from '@nestjs/common';
import { ChecklistsController } from './checklists.controller';
import { ChecklistsService } from './checklists.service';
import { ChecklistsScheduler } from './checklists.scheduler';

@Module({
  controllers: [ChecklistsController],
  providers: [ChecklistsService, ChecklistsScheduler],
  exports: [ChecklistsService],
})
export class ChecklistsModule {}
