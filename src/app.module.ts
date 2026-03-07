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

@Module({
  imports: [
    // Configuration
    AppConfigModule,
    
    // Core modules
    EventEmitterModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [AppConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'sqlite',
        database: configService.get<string>('DATABASE_PATH', 'chat_system.db'),
        autoLoadEntities: true,
        synchronize: configService.get<boolean>('TYPEORM_SYNCHRONIZE', false),
        logging: configService.get('NODE_ENV') !== 'production',
      }),
      inject: [ConfigService],
    }),

    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
      exclude: ['/conversation', '/message', '/webhook', '/stats', '/events', '/agent', '/logs'],
    }),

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
  ],
})
export class AppModule {}
