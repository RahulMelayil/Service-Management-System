import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';
import { TicketsService } from '../tickets/tickets.service.js';
import type { AuthUser } from '../common/types.js';
import type { AttachmentKind, TicketStatus } from '../generated/prisma/client.js';
import { GeoDto } from './dto/field.dto.js';
import { haversineKm, ROAD_FACTOR } from './geo.js';

const ALLOWED = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['application/pdf', '.pdf'],
]);
const MAX_BYTES = 10 * 1024 * 1024;

@Injectable()
export class FieldService {
  private readonly root: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: TicketsService,
    config: ConfigService,
  ) {
    this.root = path.resolve(config.get<string>('UPLOAD_DIR', 'uploads'));
  }

  // ---------- visits ----------

  async checkIn(ticketId: string, dto: GeoDto, actor: AuthUser) {
    const t = await this.assignedTicket(ticketId, actor, ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD']);
    const open = await this.prisma.ticketVisit.findFirst({ where: { engineerId: actor.id, checkOutAt: null } });
    if (open) throw new BadRequestException('You are still checked in at another visit. Check out first.');

    await this.prisma.$transaction(async (tx) => {
      await tx.ticketVisit.create({ data: { ticketId, engineerId: actor.id, checkInLat: dto.lat, checkInLng: dto.lng, notes: dto.notes } });
      if (t.status !== 'IN_PROGRESS') {
        await tx.serviceRequest.update({ where: { id: ticketId }, data: { status: 'IN_PROGRESS' } });
        await tx.ticketStatusHistory.create({
          data: { ticketId, fromStatus: t.status, toStatus: 'IN_PROGRESS', changedById: actor.id, remarks: 'Checked in on site' },
        });
      }
    });
    return this.visits(ticketId, actor);
  }

  async checkOut(ticketId: string, dto: GeoDto, actor: AuthUser) {
    const visit = await this.prisma.ticketVisit.findFirst({ where: { ticketId, engineerId: actor.id, checkOutAt: null } });
    if (!visit) throw new BadRequestException('You are not checked in on this ticket');
    await this.prisma.ticketVisit.update({
      where: { id: visit.id },
      data: { checkOutAt: new Date(), checkOutLat: dto.lat, checkOutLng: dto.lng, notes: dto.notes ?? visit.notes },
    });
    return this.visits(ticketId, actor);
  }

  async visits(ticketId: string, actor: AuthUser) {
    await this.tickets.findOne(ticketId, actor); // access check
    return this.prisma.ticketVisit.findMany({
      where: { ticketId },
      include: { engineer: { select: { id: true, name: true } } },
      orderBy: { checkInAt: 'asc' },
    });
  }

  /** Suggested travel for a day: distance between consecutive check-ins. Used to pre-fill TA/DA. */
  async travelSuggestion(actor: AuthUser, date: string) {
    const start = new Date(`${date.slice(0, 10)}T00:00:00`);
    const end = new Date(`${date.slice(0, 10)}T23:59:59.999`);
    const visits = await this.prisma.ticketVisit.findMany({
      where: { engineerId: actor.id, checkInAt: { gte: start, lte: end } },
      include: { ticket: { select: { id: true, ticketNo: true, customer: { select: { name: true, city: true } } } } },
      orderBy: { checkInAt: 'asc' },
    });
    const legs = visits.slice(1).map((v, i) => {
      const prev = visits[i];
      const km = haversineKm(prev.checkInLat, prev.checkInLng, v.checkInLat, v.checkInLng) * ROAD_FACTOR;
      return {
        from: prev.ticket.customer.city ?? prev.ticket.customer.name,
        to: v.ticket.customer.city ?? v.ticket.customer.name,
        ticketId: v.ticket.id,
        ticketNo: v.ticket.ticketNo,
        km: Math.round(km * 10) / 10,
      };
    });
    return {
      date: date.slice(0, 10),
      visits: visits.map((v) => ({ ticketNo: v.ticket.ticketNo, customer: v.ticket.customer.name, checkInAt: v.checkInAt })),
      legs,
      totalKm: Math.round(legs.reduce((s, l) => s + l.km, 0) * 10) / 10,
      note: 'Straight-line distance × 1.3. Travel from home/office to the first call is not included.',
    };
  }

  // ---------- attachments ----------

  async upload(ticketId: string | null, file: Express.Multer.File | undefined, kind: AttachmentKind, actor: AuthUser) {
    if (!file) throw new BadRequestException('No file uploaded (field name must be "file")');
    const ext = ALLOWED.get(file.mimetype);
    if (!ext) throw new BadRequestException('Only JPG, PNG, WEBP or PDF files are allowed');
    if (file.size > MAX_BYTES) throw new BadRequestException('File is larger than 10 MB');
    if (ticketId) await this.tickets.findOne(ticketId, actor); // access check
    return this.save(ticketId, file.buffer, file.mimetype, ext, file.originalname, kind, actor);
  }

  async saveSignature(ticketId: string, dataUrl: string, actor: AuthUser) {
    await this.assignedTicket(ticketId, actor, ['IN_PROGRESS', 'CLOSED']);
    const buffer = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
    if (buffer.length > MAX_BYTES) throw new BadRequestException('Signature image too large');
    return this.save(ticketId, buffer, 'image/png', '.png', 'customer-signature.png', 'SIGNATURE', actor);
  }

  async list(ticketId: string, actor: AuthUser) {
    await this.tickets.findOne(ticketId, actor);
    return this.prisma.attachment.findMany({
      where: { ticketId },
      select: { id: true, kind: true, fileName: true, mimeType: true, size: true, createdAt: true, uploadedBy: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Resolve a file for download after checking the viewer may see it. */
  async resolveFile(id: string, actor: AuthUser) {
    const a = await this.prisma.attachment.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('File not found');
    if (a.ticketId) {
      await this.tickets.findOne(a.ticketId, actor);
    } else if (a.uploadedById !== actor.id && !['SUPER_ADMIN', 'SERVICE_HEAD', 'SALES'].includes(actor.role)) {
      throw new ForbiddenException();
    }
    return { fullPath: path.join(this.root, a.path), mimeType: a.mimeType, fileName: a.fileName };
  }

  // ---------- helpers ----------

  private async save(
    ticketId: string | null,
    buffer: Buffer,
    mimeType: string,
    ext: string,
    originalName: string,
    kind: AttachmentKind,
    actor: AuthUser,
  ) {
    const now = new Date();
    const rel = path.join(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'), `${randomUUID()}${ext}`);
    const full = path.join(this.root, rel);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, buffer);
    return this.prisma.attachment.create({
      data: {
        ticketId,
        uploadedById: actor.id,
        kind,
        fileName: originalName.slice(0, 200),
        mimeType,
        size: buffer.length,
        path: rel.split(path.sep).join('/'),
      },
      select: { id: true, kind: true, fileName: true, mimeType: true, size: true, createdAt: true },
    });
  }

  private async assignedTicket(ticketId: string, actor: AuthUser, statuses: TicketStatus[]) {
    const t = await this.prisma.serviceRequest.findUnique({ where: { id: ticketId } });
    if (!t) throw new NotFoundException('Ticket not found');
    if (actor.role === 'ENGINEER' && t.assignedToId !== actor.id) throw new ForbiddenException('This ticket is not assigned to you');
    if (!statuses.includes(t.status)) throw new BadRequestException(`Not allowed while the ticket is ${t.status}`);
    return t;
  }
}
