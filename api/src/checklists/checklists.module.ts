import { Module } from '@nestjs/common';
import { KpisModule } from '../kpis/kpis.module';
import { ChecklistsController } from './checklists.controller';
import { ChecklistsService } from './checklists.service';
import { ChecklistsScheduler } from './checklists.scheduler';

@Module({
  imports: [KpisModule],
  controllers: [ChecklistsController],
  providers: [ChecklistsService, ChecklistsScheduler],
  exports: [ChecklistsService],
})
export class ChecklistsModule {}
