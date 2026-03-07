import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessageController } from './message.controller';
import { MessageService } from './message.service';
import { AutoReplyController } from './auto-reply.controller';
import { AutoReplyService } from './auto-reply.service';
import { AutoReply } from './auto-reply.entity';
import { TikTokAdapter } from './tiktok.adapter';
import { ShopifyAdapter } from './shopify.adapter';
import { ChannelAdapterManager } from './channel.adapter.manager';
import { MessageTemplateModule } from './template/message.template.module';
import { EventsModule } from '../events/events.module';
import { ConversationModule } from '../conversation/conversation.module';
import { EntitiesModule } from '../entities/entities.module';
import { AgentModule } from '../agent/agent.module';
import { LogsModule } from '../logs/logs.module';

@Module({
  imports: [
    EntitiesModule,
    TypeOrmModule.forFeature([AutoReply]),
    MessageTemplateModule, 
    EventsModule, 
    ConversationModule,
    AgentModule,
    LogsModule,
  ],
  controllers: [MessageController, AutoReplyController],
  providers: [MessageService, AutoReplyService, TikTokAdapter, ShopifyAdapter, ChannelAdapterManager],
  exports: [MessageService, AutoReplyService],
})
export class MessageModule {}
