import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AccessService } from '../common/access.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService, publicEmployee } from '../auth/auth.service';

/** Company roles that count as administrator roles (granting them needs employees.assign_admin). */
const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN'];

const EDITABLE_FIELDS = [
  'fullName',
  'phone',
  'jobTitle',
  'employmentType',
  'departmentId',
  'managerId',
  'status',
  'emergencyContact',
  'role',
] as const;

@Injectable()
export class EmployeesService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private activity: ActivityService,
    private auth: AuthService,
  ) {}

  /** Opening the employee directory (permission page.employees). */
  private assertDirectory(user: AuthUser) {
    if (!this.access.can(user, 'page.employees')) {
      throw new ForbiddenException('You do not have permission to view the employee directory');
    }
  }

  private assertPermission(user: AuthUser, key: string, message: string) {
    if (!this.access.can(user, key)) throw new ForbiddenException(message);
  }

  private assertCanAssignRole(user: AuthUser, role: string | undefined) {
    if (role && ADMIN_ROLES.includes(role) && !this.access.can(user, 'employees.assign_admin')) {
      throw new ForbiddenException('You do not have permission to grant administrator roles');
    }
  }

  private fields(dto: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    for (const k of EDITABLE_FIELDS) {
      if (dto[k] !== undefined) out[k] = dto[k] === '' ? null : dto[k];
    }
    if (dto.joinedAt) out.joinedAt = new Date(dto.joinedAt);
    if (dto.email) out.email = String(dto.email).trim().toLowerCase();
    return out;
  }

  private auditView(e: any) {
    return {
      fullName: e.fullName,
      email: e.email,
      phone: e.phone,
      role: e.role,
      status: e.status,
      jobTitle: e.jobTitle,
      departmentId: e.departmentId,
      managerId: e.managerId,
    };
  }

  async list(user: AuthUser, q: { status?: string; departmentId?: string; projectId?: string; search?: string }) {
    this.assertDirectory(user);
    const where: any = {};
    if (q.status) where.status = q.status;
    if (q.departmentId) where.departmentId = q.departmentId;
    if (q.projectId) where.assignments = { some: { projectId: q.projectId, active: true } };
    if (q.search) {
      where.OR = [
        { fullName: { contains: q.search, mode: 'insensitive' } },
        { email: { contains: q.search, mode: 'insensitive' } },
        { employeeCode: { contains: q.search, mode: 'insensitive' } },
      ];
    }
    const rows = await this.prisma.employee.findMany({
      where,
      orderBy: { fullName: 'asc' },
      include: {
        department: true,
        assignments: {
          where: { active: true },
          include: { project: { select: { id: true, name: true, color: true } } },
        },
      },
    });
    return rows.map((r) => publicEmployee(r));
  }

  async create(user: AuthUser, dto: Record<string, any>) {
    this.assertDirectory(user);
    this.assertPermission(user, 'employees.create', 'You do not have permission to add employees');
    this.assertCanAssignRole(user, dto.role);
    const count = await this.prisma.employee.count();
    const employeeCode = dto.employeeCode || `EMP-${String(count + 1).padStart(4, '0')}`;
    const passwordHash = await bcrypt.hash(dto.password, 10);
    let created;
    try {
      created = await this.prisma.employee.create({
        data: {
          ...this.fields(dto),
          fullName: dto.fullName,
          email: String(dto.email).trim().toLowerCase(),
          employeeCode,
          passwordHash,
          role: dto.role ?? 'EMPLOYEE',
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('An employee with this email or code already exists');
      throw err;
    }
    await this.activity.log({
      actorId: user.sub,
      subjectId: created.id,
      type: 'EMPLOYEE_CREATED',
      summary: `Created employee ${created.fullName}`,
      entityType: 'Employee',
      entityId: created.id,
      after: this.auditView(created),
    });
    return publicEmployee(created);
  }

  async update(user: AuthUser, id: string, dto: Record<string, any>) {
    this.assertDirectory(user);
    this.assertPermission(user, 'employees.edit', 'You do not have permission to edit employee profiles');
    this.assertCanAssignRole(user, dto.role);
    const before = await this.prisma.employee.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Employee not found');
    const data: Record<string, any> = this.fields(dto);
    const after = await this.prisma.employee.update({ where: { id }, data });
    if (dto.password) await this.auth.adminResetPassword(user, id, String(dto.password));
    const locked = ['SUSPENDED', 'RESIGNED', 'TERMINATED'];
    if (dto.status && locked.includes(dto.status) && !locked.includes(before.status)) {
      await this.auth.revokeSessions(user.sub, id);
    }
    await this.activity.log({
      actorId: user.sub,
      subjectId: id,
      type: 'EMPLOYEE_UPDATED',
      summary: `Updated ${after.fullName}`,
      entityType: 'Employee',
      entityId: id,
      before: this.auditView(before),
      after: this.auditView(after),
    });
    return publicEmployee(after);
  }

  async sessions(user: AuthUser, id: string) {
    this.assertDirectory(user);
    this.assertPermission(user, 'employees.edit', 'You do not have permission to manage accounts');
    if (user.sub !== id) await this.get(user, id);
    return this.auth.listSessions(id);
  }

  async revokeSessions(user: AuthUser, id: string) {
    this.assertDirectory(user);
    this.assertPermission(user, 'employees.edit', 'You do not have permission to manage accounts');
    return this.auth.revokeSessions(user.sub, id);
  }

  async resetPassword(user: AuthUser, id: string, password: string) {
    this.assertDirectory(user);
    this.assertPermission(user, 'employees.edit', 'You do not have permission to reset passwords');
    return this.auth.adminResetPassword(user, id, password);
  }

  /** Employees may update only their own contact details. */
  async updateSelf(userId: string, dto: { phone?: string; emergencyContact?: string }) {
    const data: Record<string, any> = {};
    if (dto.phone !== undefined) data.phone = dto.phone || null;
    if (dto.emergencyContact !== undefined) data.emergencyContact = dto.emergencyContact || null;
    const after = await this.prisma.employee.update({ where: { id: userId }, data });
    return publicEmployee(after);
  }

  async get(user: AuthUser, id: string) {
    if (user.sub !== id) this.assertDirectory(user);
    const e = await this.prisma.employee.findUnique({
      where: { id },
      include: {
        department: true,
        manager: { select: { id: true, fullName: true, jobTitle: true } },
        reports: { select: { id: true, fullName: true, jobTitle: true } },
        assignments: {
          include: { project: { select: { id: true, name: true, color: true, status: true } } },
          orderBy: { startDate: 'desc' },
        },
      },
    });
    if (!e) throw new NotFoundException('Employee not found');
    return publicEmployee(e);
  }

  async timeline(user: AuthUser, id: string) {
    if (user.sub !== id) this.assertDirectory(user);
    return this.prisma.activityLog.findMany({
      where: { OR: [{ subjectId: id }, { actorId: id }] },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { project: { select: { id: true, name: true } }, actor: { select: { id: true, fullName: true } } },
    });
  }

  listDepartments() {
    return this.prisma.department.findMany({ orderBy: { name: 'asc' } });
  }

  async createDepartment(user: AuthUser, name: string) {
    this.assertPermission(user, 'employees.departments', 'You do not have permission to create departments');
    try {
      return await this.prisma.department.create({ data: { name: name.trim() } });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new BadRequestException('That department already exists');
      throw err;
    }
  }
}
