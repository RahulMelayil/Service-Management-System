import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * SMS/WhatsApp sender. "console" logs only (development).
 * "webhook" POSTs {to, message} to SMS_WEBHOOK_URL. Point it at a small adapter for your provider
 * (MSG91, Gupshup, WhatsApp Business API). Indian providers require DLT-registered templates,
 * so map each message to its approved template in that adapter.
 */
@Injectable()
export class SmsProvider {
  private readonly log = new Logger('SMS');

  constructor(private readonly config: ConfigService) {}

  async send(mobile: string, message: string): Promise<void> {
    const provider = this.config.get<string>('SMS_PROVIDER', 'console');
    if (provider === 'webhook') {
      const url = this.config.getOrThrow<string>('SMS_WEBHOOK_URL');
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: `91${mobile}`, message }),
      });
      if (!res.ok) throw new Error(`SMS webhook failed: ${res.status} ${await res.text()}`);
      return;
    }
    this.log.log(`to ${mobile}: ${message}`);
  }
}
