import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessageController } from './message.controller';
import { MessageService } from './message.service';
import { AutoReplyController } from './auto-reply.controller';
import { AutoReplyService } from './auto-reply.service';
import { AutoReply } from './auto-reply.entity';
import { TikTokAdapter } from './tiktok.adapter';
import { ShopifyAdapter } from './shopify.adapter';
import { MockAdapter } from './mock.adapter';
import { ChannelAdapterManager } from './channel.adapter.manager';
import { MessageTemplateModule } from './template/message.template.module';
import { EventsModule } from '../events/events.module';
import { ConversationModule } from '../conversation/conversation.module';
import { EntitiesModule } from '../entities/entities.module';
import { LogsModule } from '../logs/logs.module';
import { ChannelModule } from '../channel/channel.module';
import { DebugModule } from '../../common/debug/debug.module';
import { RuleEngineService } from './rule-engine.service';
import { AiFallbackService } from './ai-fallback.service';
import { ProductKnowledgeModule } from '../product-knowledge/product-knowledge.module';
import { AiModule } from '../../ai/ai.module';

@Module({
  imports: [
    EntitiesModule,
    TypeOrmModule.forFeature([AutoReply]),
    MessageTemplateModule,
    EventsModule,
    ConversationModule,
    ChannelModule,
    LogsModule,
    DebugModule,
    ProductKnowledgeModule,
    AiModule,
  ],
  controllers: [MessageController, AutoReplyController],
  providers: [
    MessageService,
    AutoReplyService,
    RuleEngineService,
    AiFallbackService,
    TikTokAdapter,
    ShopifyAdapter,
    MockAdapter,
    ChannelAdapterManager,
  ],
  exports: [MessageService, AutoReplyService, ChannelAdapterManager],
})
export class MessageModule {}
