import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ServeStaticModule } from '@nestjs/serve-static';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';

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

const isProduction = (process.env.NODE_ENV || '').toLowerCase() === 'production';
const synchronizeDb = process.env.TYPEORM_SYNCHRONIZE
  ? process.env.TYPEORM_SYNCHRONIZE.toLowerCase() === 'true'
  : !isProduction;

@Module({
  imports: [
    EventEmitterModule.forRoot(),

    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: 'chat_system.db',
      autoLoadEntities: true,
      synchronize: synchronizeDb,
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
