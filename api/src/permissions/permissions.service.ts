import { BadRequestException, ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common';
import { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { ALL_PERMISSION_KEYS, PERMISSIONS, ROLE_DEFAULTS, SUPER_ONLY } from './permission-keys';

/** Company roles that hold every permission (ADMIN except the super-only ones). */
const FULL_ACCESS_ROLES = ['SUPER_ADMIN', 'ADMIN'];
/** Company roles that can be given permissions in the matrix. */
const MATRIX_ROLES = [
  'OPERATIONS_MANAGER',
  'HR_MANAGER',
  'MARKETING_MANAGER',
  'TECH_LEAD',
  'STRATEGY_CUSTOMER_RELATIONS',
  'SOCIAL_MEDIA_MANAGER',
  'EMPLOYEE',
];

@Injectable()
export class PermissionsService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}

  /** First run: fill the matrix. Later boots: grant defaults to any new role that still has none. */
  async onModuleInit() {
    const count = await this.prisma.rolePermission.count({ where: { subjectType: 'ROLE' } });
    if (count === 0) {
      await this.applyDefaults();
      return;
    }
    for (const [role, keys] of Object.entries(ROLE_DEFAULTS)) {
      const existing = await this.prisma.rolePermission.count({ where: { subjectType: 'ROLE', subject: role } });
      if (existing > 0) continue;
      await this.prisma.rolePermission.createMany({
        data: keys.map((permission) => ({ subjectType: 'ROLE', subject: role, permission })),
        skipDuplicates: true,
      });
    }
  }

  async applyDefaults() {
    const rows = Object.entries(ROLE_DEFAULTS).flatMap(([role, keys]) =>
      keys.map((permission) => ({ subjectType: 'ROLE', subject: role, permission })),
    );
    await this.prisma.rolePermission.deleteMany({ where: { subjectType: 'ROLE' } });
    await this.prisma.rolePermission.createMany({ data: rows, skipDuplicates: true });
  }

  /** Everything the user holds: granted to their company role, plus to any position they hold on a project. */
  async grantsFor(user: Pick<AuthUser, 'sub' | 'role'>): Promise<Set<string>> {
    if (FULL_ACCESS_ROLES.includes(user.role)) {
      const keys = user.role === 'SUPER_ADMIN' ? ALL_PERMISSION_KEYS : ALL_PERMISSION_KEYS.filter((k) => !SUPER_ONLY.includes(k));
      return new Set(keys);
    }
    const assignments = await this.prisma.projectAssignment.findMany({
      where: { employeeId: user.sub, active: true },
      select: { position: true },
    });
    const positions = [...new Set(assignments.map((a) => a.position))];
    const rows = await this.prisma.rolePermission.findMany({
      where: {
        OR: [
          { subjectType: 'ROLE', subject: user.role },
          ...(positions.length ? [{ subjectType: 'POSITION', subject: { in: positions } }] : []),
        ],
      },
      select: { permission: true },
    });
    return new Set(rows.map((r) => r.permission));
  }

  /** Synchronous check against the permissions loaded for this request by the JWT guard. */
  has(user: AuthUser | undefined, key: string): boolean {
    return !!user?.perms?.has(key);
  }

  assert(user: AuthUser | undefined, key: string): void {
    if (!this.has(user, key)) throw new ForbiddenException('You do not have permission for this');
  }

  async mine(user: AuthUser) {
    return { keys: [...(user.perms ?? [])].sort() };
  }

  /** Matrix data: the permissions, the roles and positions that can be granted them, and what is granted now. */
  async matrix() {
    const [assignments, items, kpis, grants] = await Promise.all([
      this.prisma.projectAssignment.findMany({ select: { position: true }, distinct: ['position'] }),
      this.prisma.checklistItem.findMany({ select: { position: true }, distinct: ['position'] }),
      this.prisma.kpiDefinition.findMany({ where: { position: { not: null } }, select: { position: true }, distinct: ['position'] }),
      this.prisma.rolePermission.findMany({ select: { subjectType: true, subject: true, permission: true } }),
    ]);
    const positions = [
      ...new Set([...assignments, ...items, ...kpis].map((r) => r.position).filter((p): p is string => !!p)),
    ].sort();
    return { permissions: PERMISSIONS, roles: MATRIX_ROLES, positions, grants };
  }

  async setGrant(dto: { subjectType: string; subject: string; permission: string; granted: boolean }) {
    if (!ALL_PERMISSION_KEYS.includes(dto.permission)) throw new BadRequestException('Unknown permission');
    if (dto.subjectType === 'ROLE' && !MATRIX_ROLES.includes(dto.subject)) {
      throw new BadRequestException('Choose a company role that can be given permissions');
    }
    if (dto.subjectType !== 'ROLE' && dto.subjectType !== 'POSITION') throw new BadRequestException('Unknown subject type');
    if (!dto.subject?.trim()) throw new BadRequestException('Choose a role or position');

    const where = { subjectType: dto.subjectType, subject: dto.subject, permission: dto.permission };
    if (dto.granted) {
      await this.prisma.rolePermission.upsert({ where: { subjectType_subject_permission: where }, update: {}, create: where });
    } else {
      await this.prisma.rolePermission.deleteMany({ where });
    }
    return { ...where, granted: dto.granted };
  }
}
