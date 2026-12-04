import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { KpisModule } from '../kpis/kpis.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [AttendanceModule, KpisModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
