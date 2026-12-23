import { Module } from '@nestjs/common';
import { FeedbackController, RatingsController } from './feedback.controller.js';

@Module({ controllers: [FeedbackController, RatingsController] })
export class FeedbackModule {}
