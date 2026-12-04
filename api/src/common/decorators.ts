import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { GlobalRole } from '@prisma/client';

/** The signed-in user. `perms` is loaded from the role and position matrix on every request. */
export interface AuthUser {
  sub: string;
  role: GlobalRole;
  perms: Set<string>;
}

export const IS_PUBLIC_KEY = 'isPublic';
/** Marks a route as reachable without a token (login only). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const PERMS_KEY = 'permissions';
/** Requires every listed permission from the role and position matrix. */
export const RequirePermission = (...keys: string[]) => SetMetadata(PERMS_KEY, keys);

/** The authenticated user from the JWT. */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

/** Synchronous permission check for services that do not inject AccessService. */
export const can = (user: AuthUser | undefined, key: string): boolean => !!user?.perms?.has(key);
