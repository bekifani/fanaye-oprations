import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { InvitesService } from './invites.service';
import { SessionsCleanup } from './sessions-cleanup';

@Module({
  controllers: [AuthController],
  providers: [AuthService, InvitesService, SessionsCleanup],
  exports: [AuthService],
})
export class AuthModule {}
