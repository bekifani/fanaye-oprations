import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../common/activity.service';

/** Strips secrets before an employee record leaves the API. */
export function publicEmployee<T extends { passwordHash?: string }>(e: T): Omit<T, 'passwordHash'> {
  const { passwordHash, ...rest } = e;
  return rest;
}

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService, private activity: ActivityService) {}

  async login(email: string, password: string) {
    const e = await this.prisma.employee.findUnique({
      where: { email: email.trim().toLowerCase() },
      include: { department: true },
    });
    if (!e || !(await bcrypt.compare(password, e.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (e.status !== 'ACTIVE' && e.status !== 'ON_LEAVE') {
      throw new UnauthorizedException('This account is not active. Contact HR.');
    }
    const token = await this.jwt.signAsync({ sub: e.id, role: e.role });
    return { token, user: publicEmployee(e) };
  }

  async me(userId: string) {
    const e = await this.prisma.employee.findUnique({
      where: { id: userId },
      include: { department: true, manager: { select: { id: true, fullName: true, jobTitle: true } } },
    });
    if (!e) throw new UnauthorizedException('Account not found');
    return publicEmployee(e);
  }

  async changePassword(userId: string, current: string, next: string) {
    const e = await this.prisma.employee.findUnique({ where: { id: userId } });
    if (!e) throw new NotFoundException('Account not found');
    if (!(await bcrypt.compare(current, e.passwordHash))) {
      throw new BadRequestException('Your current password is incorrect');
    }
    await this.prisma.employee.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(next, 10) },
    });
    await this.activity.log({ actorId: userId, subjectId: userId, type: 'PASSWORD_CHANGED', summary: 'Changed password' });
    return { ok: true };
  }
}
