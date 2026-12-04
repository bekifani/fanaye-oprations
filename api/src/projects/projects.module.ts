import { Module } from '@nestjs/common';
import { ChecklistsModule } from '../checklists/checklists.module';
import { KpisModule } from '../kpis/kpis.module';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';

@Module({
  imports: [KpisModule, ChecklistsModule],
  controllers: [ProjectsController],
  providers: [ProjectsService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
