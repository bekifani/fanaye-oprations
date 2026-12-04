import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { ChecklistsModule } from '../checklists/checklists.module';
import { FinanceModule } from '../finance/finance.module';
import { KpisModule } from '../kpis/kpis.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [AttendanceModule, ChecklistsModule, KpisModule, FinanceModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
