import { RequirePermission } from '../common/decorators';
import { Controller, Get, Query } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../common/decorators';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private svc: DashboardService) {}

  @RequirePermission('page.overview')
  @Get('overview')
  overview(@CurrentUser() user: AuthUser) {
    return this.svc.overview(user);
  }

  @Get('projects')
  projects(@CurrentUser() user: AuthUser) {
    return this.svc.projects(user);
  }

  @Get('workspace')
  workspace(@CurrentUser() user: AuthUser, @Query('projectId') projectId?: string) {
    return this.svc.workspace(user, projectId);
  }

  @Get('attention')
  attention(@CurrentUser() user: AuthUser) {
    return this.svc.attention(user);
  }
}
