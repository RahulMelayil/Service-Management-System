import { Controller, Get } from '@nestjs/common';
import { AlertsService } from './alerts.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../common/types.js';

@Controller('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  /** Everything needing the signed-in person's attention, most urgent first. */
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.alerts.forUser(user);
  }
}
