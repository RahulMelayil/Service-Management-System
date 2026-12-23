import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

interface ExpoTicket {
  status: 'ok' | 'error';
  details?: { error?: string };
}

@Injectable()
export class PushService {
  private readonly log = new Logger(PushService.name);

  constructor(private readonly prisma: PrismaService) {}

  async sendToUsers(userIds: string[], title: string, body: string, data?: Record<string, unknown>) {
    const tokens = await this.prisma.deviceToken.findMany({ where: { userId: { in: userIds } } });
    if (tokens.length === 0) return;

    for (let i = 0; i < tokens.length; i += 100) {
      const chunk = tokens.slice(i, i + 100);
      try {
        const res = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(chunk.map((t) => ({ to: t.token, title, body, data, sound: 'default' }))),
        });
        const json = (await res.json()) as { data?: ExpoTicket[] };
        // forget tokens of uninstalled apps
        const dead = (json.data ?? [])
          .map((r, idx) => (r.status === 'error' && r.details?.error === 'DeviceNotRegistered' ? chunk[idx].token : null))
          .filter((t): t is string => !!t);
        if (dead.length) await this.prisma.deviceToken.deleteMany({ where: { token: { in: dead } } });
      } catch (e) {
        this.log.warn(`push failed: ${(e as Error).message}`);
      }
    }
  }

  register(userId: string, token: string, platform: string) {
    return this.prisma.deviceToken.upsert({
      where: { token },
      update: { userId, platform },
      create: { userId, token, platform },
    });
  }

  unregister(userId: string, token: string) {
    return this.prisma.deviceToken.deleteMany({ where: { userId, token } });
  }
}
