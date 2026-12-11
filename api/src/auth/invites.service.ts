import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';

const INVITE_DAYS = 7;

/**
 * Invite links: an admin picks the person, role, position and project, shares a link,
 * and the invitee sets their own password from it.
 */
@Injectable()
export class InvitesService {
  constructor(private prisma: PrismaService, private activity: ActivityService) {}

  async create(user: AuthUser, dto: Record<string, any>) {
    const email = String(dto.email ?? '').trim().toLowerCase();
    if (!email) throw new BadRequestException('Email is required');

    // An existing employee just gets a fresh link; a new person is created first.
    let employee = await this.prisma.employee.findUnique({ where: { email } });
    if (!employee) {
      const count = await this.prisma.employee.count();
      const employeeCode = `EMP-${String(count + 1).padStart(4, '0')}`;
      // A random password: the person can only sign in after setting their own through the link.
      const placeholder = await bcrypt.hash(randomBytes(24).toString('hex'), 10);
      employee = await this.prisma.employee.create({
        data: {
          employeeCode,
          fullName: String(dto.fullName ?? '').trim(),
          email,
          passwordHash: placeholder,
          role: dto.role ?? 'EMPLOYEE',
          jobTitle: dto.jobTitle || null,
          departmentId: dto.departmentId || null,
        },
      });
    }
    if (dto.projectId && dto.position) {
      const exists = await this.prisma.projectAssignment.findFirst({
        where: { employeeId: employee.id, projectId: dto.projectId, position: dto.position },
      });
      if (!exists) {
        await this.prisma.projectAssignment.create({
          data: { employeeId: employee.id, projectId: dto.projectId, position: dto.position },
        });
      }
    }

    // Reuse a still-valid unused link; otherwise issue a new one.
    const pending = await this.prisma.invite.findFirst({
      where: { employeeId: employee.id, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    const token = pending?.token ?? randomBytes(24).toString('hex');
    const invite = pending ?? (await this.prisma.invite.create({
      data: {
        token,
        email,
        fullName: employee.fullName,
        role: employee.role,
        jobTitle: employee.jobTitle,
        employeeId: employee.id,
        createdById: user.sub,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
      },
    }));
    await this.activity.log({
      actorId: user.sub,
      subjectId: employee.id,
      type: 'INVITE_CREATED',
      summary: `Invite link for ${email} (${employee.role})`,
      entityType: 'Invite',
      entityId: invite.id,
    });
    return { token, expiresAt: invite.expiresAt, email };
  }

  /** Public: shown on the invite page before accepting. */
  async preview(token: string) {
    const invite = await this.prisma.invite.findUnique({ where: { token } });
    if (!invite) throw new NotFoundException('This invite link is not valid');
    if (invite.usedAt) throw new BadRequestException('This invite has already been used');
    if (invite.expiresAt < new Date()) throw new BadRequestException('This invite has expired');
    const employee = await this.prisma.employee.findUnique({
      where: { id: invite.employeeId },
      include: { assignments: { where: { active: true }, include: { project: { select: { name: true } } } } },
    });
    return {
      email: invite.email,
      fullName: invite.fullName,
      role: invite.role,
      jobTitle: invite.jobTitle,
      positions: employee?.assignments.map((a) => `${a.position} · ${a.project.name}`) ?? [],
    };
  }

  /** Public: sets the password and burns the invite. */
  async accept(token: string, password: string) {
    const invite = await this.prisma.invite.findUnique({ where: { token } });
    if (!invite) throw new NotFoundException('This invite link is not valid');
    if (invite.usedAt) throw new BadRequestException('This invite has already been used');
    if (invite.expiresAt < new Date()) throw new BadRequestException('This invite has expired');

    await this.prisma.$transaction([
      this.prisma.employee.update({
        where: { id: invite.employeeId },
        data: { passwordHash: await bcrypt.hash(password, 10) },
      }),
      this.prisma.invite.update({ where: { id: invite.id }, data: { usedAt: new Date() } }),
    ]);
    await this.activity.log({
      actorId: invite.employeeId,
      subjectId: invite.employeeId,
      type: 'INVITE_ACCEPTED',
      summary: `${invite.email} joined`,
      entityType: 'Invite',
      entityId: invite.id,
    });
    return { ok: true };
  }
}
