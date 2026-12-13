import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtAuthGuard, PermissionGuard } from './common/guards';
import { CommonModule } from './common/common.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { EmployeesModule } from './employees/employees.module';
import { ProjectsModule } from './projects/projects.module';
import { ChecklistsModule } from './checklists/checklists.module';
import { KpisModule } from './kpis/kpis.module';
import { EvidenceModule } from './evidence/evidence.module';
import { AttendanceModule } from './attendance/attendance.module';
import { TasksModule } from './tasks/tasks.module';
import { CustomersModule } from './customers/customers.module';
import { ActivityModule } from './activity/activity.module';
import { SettingsModule } from './settings/settings.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { ReportsModule } from './reports/reports.module';
import { PermissionsModule } from './permissions/permissions.module';
import { FinanceModule } from './finance/finance.module';
import { NotesModule } from './notes/notes.module';
import { FilesModule } from './files/files.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    CommonModule,
    AuthModule,
    EmployeesModule,
    ProjectsModule,
    ChecklistsModule,
    KpisModule,
    EvidenceModule,
    AttendanceModule,
    TasksModule,
    CustomersModule,
    ActivityModule,
    SettingsModule,
    DashboardModule,
    ReportsModule,
    PermissionsModule,
    FinanceModule,
    NotesModule,
    FilesModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AppModule {}
