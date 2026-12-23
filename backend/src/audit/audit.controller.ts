import { Controller, Get, Query } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { ListAuditQuery } from './audit.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';

// Read-only on purpose: there is no endpoint to change or remove a log entry.
@Controller('audit-logs')
@Roles('SUPER_ADMIN')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(@Query() q: ListAuditQuery) {
    return this.audit.list(q);
  }

  @Get('facets')
  facets() {
    return this.audit.facets();
  }
}
