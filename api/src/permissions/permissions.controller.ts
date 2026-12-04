import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import { IsBoolean, IsIn, IsString, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, RequirePermission } from '../common/decorators';
import { PermissionsService } from './permissions.service';

class GrantDto {
  @IsIn(['ROLE', 'POSITION'])
  subjectType: string;

  @IsString()
  @MinLength(1)
  subject: string;

  @IsString()
  permission: string;

  @IsBoolean()
  granted: boolean;
}

@Controller('permissions')
export class PermissionsController {
  constructor(private svc: PermissionsService) {}

  /** The signed-in user's permissions, used to show or hide pages and buttons. */
  @Get('me')
  mine(@CurrentUser() user: AuthUser) {
    return this.svc.mine(user);
  }

  @RequirePermission('permissions.manage')
  @Get('matrix')
  matrix() {
    return this.svc.matrix();
  }

  @RequirePermission('permissions.manage')
  @Put()
  grant(@Body() dto: GrantDto) {
    return this.svc.setGrant(dto);
  }

  /** Restores the starting grants for every company role. Position grants are kept. */
  @RequirePermission('permissions.manage')
  @Post('reset')
  async reset() {
    await this.svc.applyDefaults();
    return { ok: true };
  }
}
