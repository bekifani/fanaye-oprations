import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AccessService } from './access.service';
import { ActivityService } from './activity.service';
import { ClockService } from './clock.service';
import { SettingsService } from './settings.service';

/** Shared infrastructure available to every feature module. */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET') || 'dev-only-secret',
        signOptions: { expiresIn: (config.get<string>('JWT_EXPIRES_IN') || '12h') as any },
      }),
    }),
  ],
  providers: [AccessService, ActivityService, ClockService, SettingsService],
  exports: [JwtModule, AccessService, ActivityService, ClockService, SettingsService],
})
export class CommonModule {}
