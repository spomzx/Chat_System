import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ServeStaticModule } from '@nestjs/serve-static';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import { AppConfigModule } from './config/config.module';
import { ConfigService } from '@nestjs/config';

import { ConversationModule } from './modules/conversation/conversation.module';
import { MessageModule } from './modules/message/message.module';
import { WebhookModule } from './modules/webhook/webhook.module';
import { EventsModule } from './modules/events/events.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AgentModule } from './modules/agent/agent.module';
import { TestModule } from './modules/test/test.module';
import { OrderModule } from './modules/order/order.module';
import { CouponModule } from './modules/coupon/coupon.module';
import { AuthModule } from './modules/auth/auth.module';
import { UserModule } from './modules/user/user.module';
import { TranslationModule } from './modules/translation/translation.module';
import { ChannelModule } from './modules/channel/channel.module';
import { LogsModule } from './modules/logs/logs.module';
import { DataExportModule } from './modules/data-export/data-export.module';
import { ThrottlerModule } from './modules/throttler/throttler.module';
import { HealthModule } from './modules/health/health.module';
import { CacheModule } from './modules/cache/cache.module';
import { SentryModule } from './common/sentry/sentry.module';
import { WebSocketModule } from './modules/websocket/websocket.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { RabbitMQFeatureModule } from './modules/rabbitmq/rabbitmq-feature.module';

@Module({
  imports: [
    // Configuration
    AppConfigModule,

    // Security modules
    ThrottlerModule,

    // Monitoring module
    SentryModule,

    // Cache module
    CacheModule,

    // Core modules
    EventEmitterModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [AppConfigModule],
      useFactory: (configService: ConfigService) => {
        const databaseType = configService.get<string>(
          'DATABASE_TYPE',
          'sqlite',
        );

        if (databaseType === 'postgres') {
          return {
            type: 'postgres',
            host: configService.get<string>('POSTGRES_HOST', 'localhost'),
            port: configService.get<number>('POSTGRES_PORT', 5432),
            username: configService.get<string>(
              'POSTGRES_USERNAME',
              'postgres',
            ),
            password: configService.get<string>('POSTGRES_PASSWORD', ''),
            database: configService.get<string>(
              'POSTGRES_DATABASE',
              'chat_system',
            ),
            autoLoadEntities: true,
            synchronize: configService.get<boolean>(
              'TYPEORM_SYNCHRONIZE',
              false,
            ),
            logging: configService.get('NODE_ENV') !== 'production',
            maxQueryExecutionTime: 1000,
            // PostgreSQL特定优化
            extra: {
              max: 20, // 连接池最大连接数
              connectionTimeoutMillis: 5000,
            },
            ssl: configService.get<boolean>('POSTGRES_SSL', false),
          };
        } else {
          // 默认使用SQLite
          return {
            type: 'sqlite',
            database: configService.get<string>(
              'DATABASE_PATH',
              'chat_system.db',
            ),
            autoLoadEntities: true,
            synchronize: configService.get<boolean>(
              'TYPEORM_SYNCHRONIZE',
              false,
            ),
            logging: configService.get('NODE_ENV') !== 'production',
            // 性能优化配置
            maxQueryExecutionTime: 1000,
            // SQLite特定优化
            enableWAL: true,
            busyErrorRetry: 50,
            busyTimeout: 3000,
          };
        }
      },
      inject: [ConfigService],
    }),

    ServeStaticModule.forRoot({
      // Use workspace root to avoid resolving to dist/public when running compiled output.
      rootPath: join(process.cwd(), 'public'),
      exclude: [
        '/conversation',
        '/message',
        '/webhook',
        '/stats',
        '/events',
        '/agent',
        '/logs',
      ],
    }),

    // Health check module
    HealthModule,

    // Feature modules
    EventsModule,
    ConversationModule,
    MessageModule,
    WebhookModule,
    AnalyticsModule,
    AgentModule,
    TestModule,
    OrderModule,
    CouponModule,
    UserModule,
    AuthModule,
    TranslationModule,
    ChannelModule,
    LogsModule,
    DataExportModule,
    WebSocketModule,
    DashboardModule,
    RabbitMQFeatureModule,
  ],
})
export class AppModule {}
