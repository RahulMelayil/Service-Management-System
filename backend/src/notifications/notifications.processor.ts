import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from './notifications.service.js';
import { SmsProvider } from './sms.provider.js';
import { NOTIFICATION_QUEUE, type NotificationEvent } from './notification.types.js';
import { computeTicketTotals } from '../common/money.js';

@Processor(NOTIFICATION_QUEUE)
export class NotificationsProcessor extends WorkerHost {
  private readonly log = new Logger(NotificationsProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsProvider,
    private readonly notifications: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<NotificationEvent>): Promise<void> {
    const e = job.data;
    switch (e.type) {
      case 'TICKET_CREATED': {
        const t = await this.ticket(e.ticketId);
        await this.sms.send(t.customer.mobile, `Your service request ${t.ticketNo} has been registered. We will assign an engineer shortly.`);
        const heads = await this.prisma.user.findMany({ where: { role: 'SERVICE_HEAD', isActive: true }, select: { id: true } });
        await this.notifications.inApp(heads.map((h) => h.id), `New request ${t.ticketNo}`, `${t.customer.name}: ${t.problem.slice(0, 80)}`, `/tickets/${t.id}`);
        break;
      }
      case 'TICKET_ASSIGNED': {
        const t = await this.ticket(e.ticketId);
        if (!t.assignedTo) return;
        await this.sms.send(t.customer.mobile, `Request ${t.ticketNo}: engineer ${t.assignedTo.name} (${t.assignedTo.mobile}) will attend your call.`);
        await this.notifications.inApp([t.assignedTo.id], `Job assigned: ${t.ticketNo}`, `${t.customer.name}, ${t.customer.city ?? ''} · ${t.problem.slice(0, 80)}`, `/tickets/${t.id}`);
        break;
      }
      case 'TICKET_CLOSED': {
        const t = await this.ticket(e.ticketId);
        const totals = computeTicketTotals(t);
        await this.sms.send(t.customer.mobile, `Request ${t.ticketNo} is completed.${t.closeBillNo ? ` Bill no. ${t.closeBillNo}.` : ''} Amount received ₹${totals.paid}. Thank you!`);
        break;
      }
      case 'TADA_SUBMITTED': {
        const c = await this.prisma.taDaClaim.findUniqueOrThrow({ where: { id: e.claimId }, include: { staff: true } });
        const heads = await this.prisma.user.findMany({ where: { role: 'SERVICE_HEAD', isActive: true }, select: { id: true } });
        await this.notifications.inApp(heads.map((h) => h.id), `TA/DA claim ${c.claimNo}`, `${c.staff.name} submitted ₹${c.totalAmount} for approval`, `/tada/${c.id}`);
        break;
      }
      case 'TADA_DECIDED': {
        const c = await this.prisma.taDaClaim.findUniqueOrThrow({ where: { id: e.claimId } });
        await this.notifications.inApp([c.staffId], `TA/DA claim ${c.claimNo} ${c.status.toLowerCase()}`, c.remarks ?? '', `/tada/${c.id}`);
        break;
      }
    }
    this.log.debug(`processed ${e.type}`);
  }

  private ticket(id: string) {
    return this.prisma.serviceRequest.findUniqueOrThrow({
      where: { id },
      include: { customer: true, assignedTo: true, spares: true, charges: true, payments: true },
    });
  }
}
