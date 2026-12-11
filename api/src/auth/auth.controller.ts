import { Body, Controller, Get, Ip, Param, Post, Req, Res } from '@nestjs/common';
import { IsBoolean, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { Request, Response } from 'express';
import { AuthUser, CurrentUser, Public, RequirePermission } from '../common/decorators';
import { AuthService } from './auth.service';
import { InvitesService } from './invites.service';

const REFRESH_COOKIE = 'ops_refresh';

class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;

  @IsOptional()
  @IsBoolean()
  remember?: boolean;
}

class RefreshDto {
  @IsOptional() @IsString() refreshToken?: string;
}

class LogoutDto {
  @IsOptional() @IsString() refreshToken?: string;
}

class ChangePasswordDto {
  @IsString()
  currentPassword: string;

  @IsString()
  @MinLength(8)
  newPassword: string;
}

class InviteDto {
  @IsEmail() email: string;
  @IsString() @MinLength(2) fullName: string;
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsString() jobTitle?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() projectId?: string;
  @IsOptional() @IsString() position?: string;
}

class AcceptInviteDto {
  @IsString() @MinLength(8) password: string;
}

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private invites: InvitesService) {}

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: Request, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    return this.auth
      .login(dto.email, dto.password, { remember: dto.remember, userAgent: req.headers['user-agent'], ip })
      .then((r) => {
        this.setRefreshCookie(res, r.refreshToken, dto.remember !== false);
        return r;
      });
  }

  /** Exchanges the refresh token for a new access token. Reads the httpOnly cookie or a body token. */
  @Public()
  @Post('refresh')
  async refresh(@Body() dto: RefreshDto, @Req() req: Request, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    const token = dto.refreshToken || req.cookies?.[REFRESH_COOKIE];
    try {
      const r = await this.auth.refresh(token, { userAgent: req.headers['user-agent'], ip });
      this.setRefreshCookie(res, r.refreshToken, true);
      return r;
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
      throw err;
    }
  }

  @Public()
  @Post('logout')
  async logout(@Body() dto: LogoutDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(dto.refreshToken || req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    return { ok: true };
  }

  private setRefreshCookie(res: Response, token: string, remember: boolean) {
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/auth',
      maxAge: (remember ? 30 : 7) * 24 * 60 * 60 * 1000,
    });
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.sub);
  }

  @Post('change-password')
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user.sub, dto.currentPassword, dto.newPassword);
  }

  /** Admin: create an invite link for a new team member. */
  @Post('invites')
  @RequirePermission('employees.create')
  createInvite(@CurrentUser() user: AuthUser, @Body() dto: InviteDto) {
    return this.invites.create(user, dto);
  }

  /** Public: what the invite page shows before the person sets a password. */
  @Public()
  @Get('invites/:token')
  previewInvite(@Param('token') token: string) {
    return this.invites.preview(token);
  }

  /** Public: the invitee sets their password and joins. */
  @Public()
  @Post('invites/:token/accept')
  acceptInvite(@Param('token') token: string, @Body() dto: AcceptInviteDto) {
    return this.invites.accept(token, dto.password);
  }
}
