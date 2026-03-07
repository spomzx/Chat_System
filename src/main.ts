import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

import { AnalyticsService } from './modules/analytics/analytics.service';
import { LogsService } from './modules/logs/logs.service';

async function bootstrap() {
  try {
    const app = await NestFactory.create(AppModule);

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

    await app.listen(4000);
    console.log('Server is running on port 4000');
  } catch (error) {
    console.error('Error starting server:', error);
    process.exit(1);
  }
}
bootstrap();
