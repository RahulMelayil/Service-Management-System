import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { NotificationsService } from './notifications.service.js';
import { NotificationsProcessor } from './notifications.processor.js';
import { NotificationsController } from './notifications.controller.js';
import { DevicesController } from './devices.controller.js';
import { PushService } from './push.service.js';
import { SmsProvider } from './sms.provider.js';
import { NOTIFICATION_QUEUE } from './notification.types.js';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST', 'localhost'),
          port: Number(config.get('REDIS_PORT', 6379)),
        },
      }),
    }),
    BullModule.registerQueue({ name: NOTIFICATION_QUEUE }),
  ],
  controllers: [NotificationsController, DevicesController],
  providers: [NotificationsService, NotificationsProcessor, SmsProvider, PushService],
  exports: [NotificationsService, SmsProvider, PushService],
})
export class NotificationsModule {}
