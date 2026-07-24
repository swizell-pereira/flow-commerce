import { RequestMethod, Type, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from '../filters/http-exception.filter';
import { ResponseInterceptor } from '../interceptors/response.interceptor';
import {
  setLoggerServiceName,
  StructuredLogger,
} from '../logging/structured.logger';

export interface BootstrapOptions {
  module: Type<unknown>;
  serviceName: string;
  title: string;
  description: string;
  defaultPort: number;
  bearerAuth?: boolean;
  cors?: boolean;
  /** When false, do not set Nest global prefix `api/v1` (e.g. api-gateway). Default true. */
  globalPrefix?: boolean;
  /** When false, skip success envelope interceptor (proxies must pass through). Default true. */
  responseEnvelope?: boolean;
  /** When false, skip default Swagger setup (custom docs portal). Default true. */
  swagger?: boolean;
}

/**
 * Standard Nest bootstrap for FlowCommerce microservices.
 */
export async function bootstrapService(
  options: BootstrapOptions,
): Promise<void> {
  setLoggerServiceName(options.serviceName);

  // Explicit Express adapter so Nest resolves the HTTP driver from this package
  // (avoids "No driver (HTTP) has been selected" when @nestjs/core is nested
  // under packages/shared-utils in Docker/file: installs).
  const app = await NestFactory.create(options.module, new ExpressAdapter(), {
    bufferLogs: true,
  });
  app.useLogger(new StructuredLogger());
  app.enableShutdownHooks();

  const config = app.get(ConfigService);

  if (options.globalPrefix !== false) {
    app.setGlobalPrefix('api/v1', {
      exclude: [
        { path: 'health', method: RequestMethod.GET },
        { path: 'ready', method: RequestMethod.GET },
        { path: 'metrics', method: RequestMethod.GET },
      ],
    });
  }

  if (options.cors !== false) {
    const corsOrigin = config.get<string>(
      'CORS_ORIGIN',
      'http://localhost:3001',
    );
    app.enableCors({
      origin: corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    });
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());
  if (options.responseEnvelope !== false) {
    app.useGlobalInterceptors(new ResponseInterceptor());
  }

  if (options.swagger !== false) {
    const swaggerBuilder = new DocumentBuilder()
      .setTitle(options.title)
      .setDescription(options.description)
      .setVersion('1.0');
    if (options.bearerAuth !== false) {
      swaggerBuilder.addBearerAuth();
    }
    const swagger = swaggerBuilder.build();
    SwaggerModule.setup(
      'docs',
      app,
      SwaggerModule.createDocument(app, swagger),
    );
  }

  const port = config.get<number>('PORT', options.defaultPort);
  await app.listen(port);

  const logger = new StructuredLogger('Bootstrap');
  logger.log(
    JSON.stringify({
      msg: `${options.serviceName.replace(/-/g, '_')}_started`,
      port,
      docs: `/docs`,
      health: `/health`,
      ready: `/ready`,
      metrics: `/metrics`,
    }),
  );
}
