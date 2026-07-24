import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import {
  HttpExceptionFilter,
  StructuredLogger,
  setLoggerServiceName,
} from '@flowcommerce/shared-utils';
import { AppModule } from './app.module';

/**
 * Gateway boots with NestFactory from this app's node_modules so Express is
 * always resolved (shared-utils NestFactory can nest under packages/).
 */
async function bootstrap() {
  setLoggerServiceName('api-gateway');

  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(new StructuredLogger());
  app.enableShutdownHooks();

  const config = app.get(ConfigService);
  const corsOrigin = config.get<string>(
    'CORS_ORIGIN',
    'http://localhost:3001,http://localhost:3008',
  );
  app.enableCors({
    origin: corsOrigin.split(',').map((o) => o.trim()).filter(Boolean),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const port = config.get<number>('PORT', 3080);
  await app.listen(port);
}

void bootstrap();
