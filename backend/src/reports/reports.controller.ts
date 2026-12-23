import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';
import { ReportsService, parseRange } from './reports.service.js';
import { reportToXlsx } from './excel.js';
import type { ReportResult } from './report.types.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { RequireModule } from '../access/require-module.js';

class RangeQuery {
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsIn(['day', 'week', 'month', 'year']) period?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsIn(['json', 'xlsx']) format?: string;
}

@Controller('reports')
@RequireModule('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('staff-performance')
  async staff(@Query() q: RangeQuery, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.reports.staffPerformance(parseRange(q.from, q.to)), q, res);
  }

  @Get('calls-summary')
  async calls(@Query() q: RangeQuery, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.reports.callsSummary(parseRange(q.from, q.to), q.period), q, res);
  }

  @Get('collections')
  async collections(@Query() q: RangeQuery, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.reports.collections(parseRange(q.from, q.to)), q, res);
  }

  @Get('customer-sales-service')
  async customer(@Query() q: RangeQuery, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.reports.customerSalesService(parseRange(q.from, q.to), q.period, q.customerId), q, res);
  }

  @Get('spares-consumption')
  async spares(@Query() q: RangeQuery, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.reports.sparesConsumption(parseRange(q.from, q.to)), q, res);
  }

  @Get('engineer-collections')
  async engineerCollections(@Query() q: RangeQuery, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.reports.engineerCollections(parseRange(q.from, q.to)), q, res);
  }

  @Get('engineer-reimbursements')
  async engineerReimbursements(@Query() q: RangeQuery, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.reports.engineerReimbursements(parseRange(q.from, q.to)), q, res);
  }

  @Get('tada')
  async tada(@Query() q: RangeQuery, @Res({ passthrough: true }) res: Response) {
    return this.send(await this.reports.tada(parseRange(q.from, q.to)), q, res);
  }

  private async send(report: ReportResult, q: RangeQuery, res: Response) {
    if (q.format !== 'xlsx') return report;
    const range = parseRange(q.from, q.to);
    const subtitle = `${range.from.toDateString()} to ${range.to.toDateString()}`;
    const file = await reportToXlsx(report, subtitle);
    const name = report.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}.xlsx"`,
    });
    return new StreamableFile(file);
  }
}
