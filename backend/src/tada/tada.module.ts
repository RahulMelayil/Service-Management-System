import { Module } from '@nestjs/common';
import { TadaController } from './tada.controller.js';
import { TadaService } from './tada.service.js';

@Module({ controllers: [TadaController], providers: [TadaService] })
export class TadaModule {}
