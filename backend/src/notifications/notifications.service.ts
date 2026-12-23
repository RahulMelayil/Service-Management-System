import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service.js';
import { PushService } from './push.service.js';
import { NOTIFICATION_QUEUE, type NotificationEvent } from './notification.types.js';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectQueue(NOTIFICATION_QUEUE) private readonly queue: Queue,
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  /** Fire-and-forget: queue failures never break the main request. */
  async emit(event: NotificationEvent) {
    try {
      await this.queue.add(event.type, event, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      });
    } catch {
      // Redis down: ignore, the action itself succeeded
    }
  }

  async inApp(userIds: string[], title: string, body: string, link?: string) {
    if (userIds.length === 0) return;
    await this.prisma.notification.createMany({ data: userIds.map((userId) => ({ userId, title, body, link })) });
    await this.push.sendToUsers(userIds, title, body, link ? { link } : undefined);
  }

  list(userId: string) {
    return this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  async markRead(userId: string, id?: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }
}
