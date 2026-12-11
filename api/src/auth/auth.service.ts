import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityService } from '../common/activity.service';

/** Strips secrets before an employee record leaves the API. */
export function publicEmployee<T extends { passwordHash?: string }>(e: T): Omit<T, 'passwordHash'> {
  const { passwordHash, ...rest } = e;
  return rest;
}

/** Short-lived access token lifetime. The refresh token carries the long session. */
const ACCESS_TOKEN_TTL = '15m';
/** Refresh token lifetime: 30 days, or 7 days when "remember me" is off. */
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const REFRESH_TTL_SHORT_MS = 7 * 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService, private activity: ActivityService) {}

  /** Issues a 15-minute access token plus a rotating refresh token stored (hashed) in the database. */
  private async issueTokens(employee: { id: string; role: any }, opts: { remember?: boolean; userAgent?: string; ip?: string } = {}) {
    const accessToken = await this.jwt.signAsync({ sub: employee.id, role: employee.role }, { expiresIn: ACCESS_TOKEN_TTL });
    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + (opts.remember === false ? REFRESH_TTL_SHORT_MS : REFRESH_TTL_MS));
    await this.prisma.refreshSession.create({
      data: {
        employeeId: employee.id,
        tokenHash: hashToken(refreshToken),
        userAgent: opts.userAgent?.slice(0, 200) ?? null,
        ip: opts.ip ?? null,
        expiresAt,
      },
    });
    return { accessToken, refreshToken, expiresIn: 900 };
  }

  async login(email: string, password: string, meta: { remember?: boolean; userAgent?: string; ip?: string } = {}) {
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
    const tokens = await this.issueTokens(e, meta);
    // `token` is kept for older clients; new clients use accessToken + refreshToken.
    return { ...tokens, token: tokens.accessToken, user: publicEmployee(e) };
  }

  /**
   * Exchanges a refresh token for a new pair. The old token is rotated out. If an already-used
   * token is presented again (possible theft), the whole session is revoked.
   */
  async refresh(refreshToken: string, meta: { userAgent?: string; ip?: string } = {}) {
    if (!refreshToken) throw new UnauthorizedException('Please sign in');
    const row = await this.prisma.refreshSession.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { employee: true },
    });
    if (!row) throw new UnauthorizedException('Your session has expired. Please sign in again.');
    if (row.revokedAt) {
      // Reuse of a rotated token: revoke every session for this employee.
      await this.prisma.refreshSession.updateMany({
        where: { employeeId: row.employeeId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Your session was ended for security. Please sign in again.');
    }
    if (row.expiresAt < new Date()) throw new UnauthorizedException('Your session has expired. Please sign in again.');
    if (row.employee.status !== 'ACTIVE' && row.employee.status !== 'ON_LEAVE') {
      throw new UnauthorizedException('This account is not active. Contact HR.');
    }

    const tokens = await this.issueTokens(row.employee, meta);
    await this.prisma.refreshSession.update({
      where: { id: row.id },
      data: { revokedAt: new Date(), lastUsedAt: new Date() },
    });
    return tokens;
  }

  /** Ends this session (logout). Other devices are unaffected. */
  async logout(refreshToken: string | undefined) {
    if (refreshToken) {
      await this.prisma.refreshSession.updateMany({
        where: { tokenHash: hashToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { ok: true };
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
    // Changing a password ends every other session.
    await this.prisma.refreshSession.updateMany({ where: { employeeId: userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.activity.log({ actorId: userId, subjectId: userId, type: 'PASSWORD_CHANGED', summary: 'Changed password' });
    return { ok: true };
  }
}
