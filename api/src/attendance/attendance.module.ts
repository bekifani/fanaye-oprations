import { Module } from '@nestjs/common';
import { AttendanceController, LeaveController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { LeaveService } from './leave.service';

@Module({
  controllers: [AttendanceController, LeaveController],
  providers: [AttendanceService, LeaveService],
  exports: [AttendanceService, LeaveService],
})
export class AttendanceModule {}
