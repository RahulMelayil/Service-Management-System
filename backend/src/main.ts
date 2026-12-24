import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.set('trust proxy', 1); // real client IP behind Caddy/nginx, needed for rate limiting
  app.use(json({ limit: '5mb' })); // signature images can be big
  app.setGlobalPrefix('api/v1');
  app.enableCors({
  origin: (
    process.env.CORS_ORIGINS ??
    'http://localhost:5173,https://rahulmelayil.github.io'
  ).split(','),
  credentials: true,
});
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true }, // "?page=2" -> 2
    }),
  );
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
