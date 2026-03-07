import { Module } from '@nestjs/common';
import { WebhookController } from './webhook.controller';
import { MessageModule } from '../message/message.module';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [MessageModule, EventsModule],
  controllers: [WebhookController],
})
export class WebhookModule {}
