import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { RequestMethod, ValidationPipe, VersioningType } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import compression from 'compression';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

import { AnalyticsService } from './modules/analytics/analytics.service';
import { LogsService } from './modules/logs/logs.service';

async function bootstrap() {
  try {
    const app = await NestFactory.create(AppModule);
    const configService = app.get(ConfigService);

    // Security middleware
    app.use(helmet());

    // Compression middleware
    app.use(compression());

    // CORS configuration
    const corsOrigins = configService.get<string[]>('CORS_ORIGINS', [
      'http://localhost:3000',
      'http://localhost:4000',
    ]);
    app.enableCors({
      origin: corsOrigins,
      credentials: true,
    });

    // Global API prefix
    const apiPrefix = configService.get<string>('API_PREFIX', 'api');
    app.setGlobalPrefix(apiPrefix, {
      exclude: [
        {
          path: '/translation/translate',
          method: RequestMethod.GET,
        },
      ],
    });

    // API versioning configuration
    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: '1',
    });

    // Global validation pipe
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    // Global exception filter
    app.useGlobalFilters(new HttpExceptionFilter());

    // Swagger API documentation
    const swaggerConfig = new DocumentBuilder()
      .setTitle('客服系统 API')
      .setDescription('客服系统 REST API 文档')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('auth', '认证相关')
      .addTag('conversation', '会话管理')
      .addTag('message', '消息管理')
      .addTag('webhook', 'Webhook接口')
      .addTag('health', '健康检查')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig, {
      ignoreGlobalPrefix: false,
    });
    SwaggerModule.setup(`${apiPrefix}/docs`, app, document, {
      customSiteTitle: '客服系统 API 文档',
      swaggerOptions: {
        persistAuthorization: true,
        tagsSorter: 'alpha',
        operationsSorter: 'alpha',
      },
    });

    // ✅ 统计访问：必须写在 app 创建之后
    const analytics = app.get(AnalyticsService, { strict: false });
    const logs = app.get(LogsService, { strict: false });
    const features = configService.get<{
      analytics?: boolean;
      logs?: boolean;
    }>('features', {});

    if (features.analytics && analytics) {
      app.use((req: any, _res: any, next: any) => {
        const url = (req.originalUrl || req.url || '').toString();

        const shouldTrack =
          url === '/' ||
          url.endsWith('/chat.html') ||
          url.endsWith('/chat.js') ||
          url.endsWith('/chat.css');

        if (shouldTrack) analytics.track(req);
        next();
      });
    }

    if (features.logs && logs) {
      app.use((req: any, res: any, next: any) => {
        const startedAt = Date.now();
        res.on('finish', () => {
          const durationMs = Date.now() - startedAt;
          logs.logHttpRequest(req, res, durationMs);
        });
        next();
      });
    }

    const port = configService.get<number>('PORT', 4000);
    await app.listen(port);

    console.log(
      `🚀 Application is running on: http://localhost:${port}/${apiPrefix}`,
    );
    console.log(`📁 Static files served from: ./public`);
    console.log(
      `📚 API Documentation: http://localhost:${port}/${apiPrefix}/docs`,
    );
    const databaseType = configService.get<string>('DATABASE_TYPE', 'sqlite');
    const databaseTarget =
      databaseType === 'postgres'
        ? `${configService.get<string>('POSTGRES_HOST', 'localhost')}:${configService.get<number>('POSTGRES_PORT', 5432)}/${configService.get<string>('POSTGRES_DATABASE', 'chat_system')}`
        : configService.get<string>('DATABASE_PATH', 'chat_system.db');
    console.log(`🗄️  Database (${databaseType}): ${databaseTarget}`);
    console.log(
      `🌍 Environment: ${configService.get<string>('NODE_ENV', 'development')}`,
    );
  } catch (error) {
    console.error('❌ Error starting server:', error);
    process.exit(1);
  }
}
bootstrap();
