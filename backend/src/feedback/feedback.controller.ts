import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { RequireModule } from '../access/require-module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';

class FeedbackDto {
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @IsString() @Length(0, 1000) comment?: string;
}

class ListFeedbackQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number;
  @IsOptional() @IsUUID() engineerId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

@Controller('tickets')
export class FeedbackController {
  constructor(private readonly prisma: PrismaService) {}

  @Post(':id/feedback')
  @Roles('CUSTOMER')
  async give(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FeedbackDto, @CurrentUser() user: AuthUser) {
    const t = await this.prisma.serviceRequest.findUnique({ where: { id }, include: { customer: true, feedback: true } });
    if (!t || t.customer.userId !== user.id) throw new NotFoundException('Ticket not found');
    if (!['CLOSED', 'INVOICED'].includes(t.status)) throw new BadRequestException('You can rate a request after it is completed');
    if (t.feedback) throw new BadRequestException('Feedback already given');
    return this.prisma.feedback.create({ data: { ticketId: id, rating: dto.rating, comment: dto.comment } });
  }
}

/** What customers said about the service, for the people who run it. An engineer given this page sees only their own calls. */
@Controller('feedback')
@RequireModule('ratings')
export class RatingsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query() q: ListFeedbackQuery, @CurrentUser() user: AuthUser) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const ticket = user.role === 'ENGINEER' ? { assignedToId: user.id } : q.engineerId ? { assignedToId: q.engineerId } : {};
    const base = { ticket };
    const where = { ...base, ...(q.rating ? { rating: q.rating } : {}) };
    const [rows, total, groups, avg] = await this.prisma.$transaction([
      this.prisma.feedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { ticket: { select: { id: true, ticketNo: true, problem: true, assignedTo: { select: { id: true, name: true } }, customer: { select: { id: true, name: true } } } } },
      }),
      this.prisma.feedback.count({ where }),
      this.prisma.feedback.groupBy({ by: ['rating'], where: base, _count: { _all: true }, orderBy: { rating: 'asc' } }),
      this.prisma.feedback.aggregate({ where: base, _avg: { rating: true }, _count: { _all: true } }),
    ]);
    const byRating: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const g of groups) byRating[g.rating] = g._count._all;
    return {
      items: rows, total, page, limit,
      summary: { count: avg._count._all, average: avg._avg.rating ? Math.round(avg._avg.rating * 100) / 100 : null, byRating },
    };
  }
}
