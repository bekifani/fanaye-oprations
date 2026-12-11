import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

/** Deletes refresh sessions that expired or were revoked long ago, so the table stays small. */
@Injectable()
export class SessionsCleanup {
  private readonly logger = new Logger(SessionsCleanup.name);

  constructor(private prisma: PrismaService) {}

  @Cron('0 30 3 * * *')
  async cleanup() {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const { count } = await this.prisma.refreshSession.deleteMany({
      where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: cutoff } }] },
    });
    if (count) this.logger.log(`Removed ${count} old session(s)`);
  }
}
