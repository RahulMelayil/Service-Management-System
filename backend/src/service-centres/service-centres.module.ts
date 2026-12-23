import { Module } from '@nestjs/common';
import { ServiceCentresController } from './service-centres.controller.js';
import { ServiceCentresService } from './service-centres.service.js';

@Module({ controllers: [ServiceCentresController], providers: [ServiceCentresService], exports: [ServiceCentresService] })
export class ServiceCentresModule {}
