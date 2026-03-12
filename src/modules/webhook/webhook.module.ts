import { Module } from '@nestjs/common';
import { WebhookController } from './webhook.controller';
import { ChatDomainModule } from '../chat-domain/chat-domain.module';
import { EventsModule } from '../events/events.module';
import { MessageModule } from '../message/message.module';
import { EntitiesModule } from '../entities/entities.module';
import { ChannelModule } from '../channel/channel.module';
import { DebugModule } from '../../common/debug/debug.module';
import { QueueModule } from 'src/infra/mq/queue.module';
import { TikTokWebhookAdapter } from './adapters/tiktok-webhook.adapter';
import { ShopifyWebhookAdapter } from './adapters/shopify-webhook.adapter';
import { MessageSendWorker } from './workers/message-send.worker';

@Module({
  imports: [
    ChatDomainModule,
    EventsModule,
    MessageModule,
    EntitiesModule,
    ChannelModule,
    DebugModule,
    QueueModule,
  ],
  controllers: [WebhookController],
  providers: [TikTokWebhookAdapter, ShopifyWebhookAdapter, MessageSendWorker],
  exports: [MessageSendWorker],
})
export class WebhookModule {}
