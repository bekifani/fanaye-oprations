import { RequirePermission } from '../common/decorators';
import { Controller, ForbiddenException, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { AuthUser, CurrentUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

@Controller()
export class ActivityController {
  constructor(private prisma: PrismaService, private access: AccessService) {}

  /**
   * Unified activity history and audit trail. Company-wide roles see everything; others see
   * their own activity and activity in projects they can access.
   */
  @RequirePermission('page.activity')
  @Get('activity')
  async list(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('employeeId') employeeId?: string,
    @Query('type') type?: string,
    @Query('entityType') entityType?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    const and: any[] = [];
    const where: any = { AND: and };
    if (projectId) {
      if (!(await this.access.canViewProject(user, projectId))) throw new ForbiddenException('No access to this project');
      where.projectId = projectId;
    }
    if (employeeId) where.OR = [{ subjectId: employeeId }, { actorId: employeeId }];
    if (type) where.type = type;
    if (entityType) where.entityType = entityType;
    if (from) and.push({ createdAt: { gte: new Date(from) } });
    if (to) and.push({ createdAt: { lte: new Date(to + 'T23:59:59Z') } });
    if (!this.access.hasCompanyView(user)) {
      const visible = (await this.access.visibleProjectIds(user)) ?? [];
      and.push({ OR: [{ actorId: user.sub }, { subjectId: user.sub }, { projectId: { in: visible } }] });
    }
    return this.prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit) || 100, 500),
      include: {
        actor: { select: { id: true, fullName: true } },
        subject: { select: { id: true, fullName: true } },
        project: { select: { id: true, name: true } },
      },
    });
  }

  @Get('notifications')
  notifications(@CurrentUser() user: AuthUser, @Query('unread') unread?: string) {
    return this.prisma.notification.findMany({
      where: { recipientId: user.sub, ...(unread === 'true' ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  @Get('notifications/unread-count')
  async unreadCount(@CurrentUser() user: AuthUser) {
    const count = await this.prisma.notification.count({ where: { recipientId: user.sub, readAt: null } });
    return { count };
  }

  @Patch('notifications/:id/read')
  async markRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.prisma.notification.updateMany({
      where: { id, recipientId: user.sub, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }

  @Post('notifications/read-all')
  async markAll(@CurrentUser() user: AuthUser) {
    const res = await this.prisma.notification.updateMany({
      where: { recipientId: user.sub, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: res.count };
  }
}
