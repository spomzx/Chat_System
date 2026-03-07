import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import * as compression from 'compression';
import helmet from 'helmet';
import { AppModule } from './app.module';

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
    const corsOrigins = configService.get<string[]>('CORS_ORIGINS', ['http://localhost:3000', 'http://localhost:4000']);
    app.enableCors({
      origin: corsOrigins,
      credentials: true,
    });
    
    // Global API prefix
    const apiPrefix = configService.get<string>('API_PREFIX', 'api');
    app.setGlobalPrefix(apiPrefix);
    
    // Global validation pipe
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));

    // ✅ 统计访问：必须写在 app 创建之后
    const analytics = app.get(AnalyticsService);
    const logs = app.get(LogsService);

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

    app.use((req: any, res: any, next: any) => {
      const startedAt = Date.now();
      res.on('finish', () => {
        const durationMs = Date.now() - startedAt;
        logs.logHttpRequest(req, res, durationMs);
      });
      next();
    });

            const port = configService.get<number>('PORT', 4000);
    await app.listen(port);
    
    console.log(`🚀 Application is running on: http://localhost:${port}/${apiPrefix}`);
    console.log(`📁 Static files served from: ./public`);
    console.log(`🗄️  Database: ${configService.get<string>('DATABASE_PATH', 'chat_system.db')}`);
    console.log(`🌍 Environment: ${configService.get<string>('NODE_ENV', 'development')}`);
    
  } catch (error) {
    console.error('❌ Error starting server:', error);
    process.exit(1);
  }
}
bootstrap();
