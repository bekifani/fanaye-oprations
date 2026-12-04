import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from './decorators';

/**
 * Central authorization. Global capabilities come from the role and position matrix (AuthUser.perms);
 * project-level data is limited to projects where the user holds an assignment or a manager role.
 */
@Injectable()
export class AccessService {
  constructor(private prisma: PrismaService) {}

  /** True when the role and position matrix grants the permission. */
  can(user: AuthUser, key: string): boolean {
    return !!user.perms?.has(key);
  }

  /** Sees every project and company-wide data (permission company.view). */
  hasCompanyView(user: AuthUser): boolean {
    return this.can(user, 'company.view');
  }

  /** Can configure the project: team, checklists, KPIs, settings. */
  async canManageProject(user: AuthUser, projectId: string): Promise<boolean> {
    if (this.can(user, 'projects.manage_all')) return true;
    const p = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { projectManagerId: true, operationalManagerId: true },
    });
    return !!p && (p.projectManagerId === user.sub || p.operationalManagerId === user.sub);
  }

  async canViewProject(user: AuthUser, projectId: string): Promise<boolean> {
    if (this.hasCompanyView(user)) return true;
    if (await this.canManageProject(user, projectId)) return true;
    const p = await this.prisma.project.findUnique({ where: { id: projectId }, select: { marketingManagerId: true } });
    if (p?.marketingManagerId === user.sub) return true;
    const count = await this.prisma.projectAssignment.count({
      where: { projectId, employeeId: user.sub, active: true },
    });
    return count > 0;
  }

  async assertManage(user: AuthUser, projectId: string): Promise<void> {
    if (!(await this.canManageProject(user, projectId))) {
      throw new ForbiddenException('Only the project managers or operations managers can change this project');
    }
  }

  async assertView(user: AuthUser, projectId: string): Promise<void> {
    if (!(await this.canViewProject(user, projectId))) {
      throw new ForbiddenException('You do not have access to this project');
    }
  }

  /** Project ids the user can see, or null when they can see every project. */
  async visibleProjectIds(user: AuthUser): Promise<string[] | null> {
    if (this.hasCompanyView(user)) return null;
    const rows = await this.prisma.project.findMany({
      where: {
        OR: [
          { projectManagerId: user.sub },
          { operationalManagerId: user.sub },
          { marketingManagerId: user.sub },
          { assignments: { some: { employeeId: user.sub, active: true } } },
        ],
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /** Prisma `where` fragment restricting project-scoped rows to what the user can see. */
  async projectFilter(user: AuthUser): Promise<{ projectId?: { in: string[] } }> {
    const ids = await this.visibleProjectIds(user);
    return ids === null ? {} : { projectId: { in: ids } };
  }
}
