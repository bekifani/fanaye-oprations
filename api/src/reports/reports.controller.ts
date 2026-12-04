import { RequirePermission } from '../common/decorators';
import { Controller, Get, Header, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AuthUser, CurrentUser } from '../common/decorators';
import { ReportsService } from './reports.service';

@RequirePermission('page.reports')
@Controller('reports')
export class ReportsController {
  constructor(private svc: ReportsService) {}

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async export(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
    @Query('type') type: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('projectId') projectId?: string,
  ) {
    const { filename, csv } = await this.svc.exportCsv(user, type, from, to, projectId);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return csv;
  }

  @Get('ranking')
  ranking(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.svc.ranking(user, from, to, projectId);
  }

  @Get('project')
  project(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.svc.projectReport(user, projectId, from, to);
  }
}
