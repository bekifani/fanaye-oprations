import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AccessService } from './access.service';
import { ActivityService } from './activity.service';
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
  providers: [AccessService, ActivityService, SettingsService],
  exports: [JwtModule, AccessService, ActivityService, SettingsService],
})
export class CommonModule {}
