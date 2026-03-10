import { Module } from '@nestjs/common';
import { WebhookController } from './webhook.controller';
import { MessageModule } from '../message/message.module';
import { EventsModule } from '../events/events.module';
import { DebugModule } from '../../common/debug/debug.module';

@Module({
  imports: [MessageModule, EventsModule, DebugModule],
  controllers: [WebhookController],
})
export class WebhookModule {}
