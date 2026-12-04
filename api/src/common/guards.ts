import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PermissionsService } from '../permissions/permissions.service';
import { AuthUser, IS_PUBLIC_KEY, PERMS_KEY } from './decorators';

/** Requires a valid bearer token on every route unless marked @Public(). Loads the user's permissions. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private jwt: JwtService, private reflector: Reflector, private perms: PermissionsService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;
    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers['authorization'] || '';
    if (!header.startsWith('Bearer ')) throw new UnauthorizedException('Please sign in');
    let payload: { sub: string; role: AuthUser['role'] };
    try {
      payload = await this.jwt.verifyAsync(header.slice(7));
    } catch {
      throw new UnauthorizedException('Your session has expired. Please sign in again.');
    }
    const perms = await this.perms.grantsFor(payload);
    req.user = { sub: payload.sub, role: payload.role, perms } satisfies AuthUser;
    return true;
  }
}

/** Enforces @RequirePermission(...) on the route or controller. */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const keys = this.reflector.getAllAndOverride<string[]>(PERMS_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!keys || keys.length === 0) return true;
    const user: AuthUser | undefined = ctx.switchToHttp().getRequest().user;
    if (!user) throw new ForbiddenException('Please sign in');
    if (keys.every((k) => user.perms.has(k))) return true;
    throw new ForbiddenException('You do not have permission to open this');
  }
}
