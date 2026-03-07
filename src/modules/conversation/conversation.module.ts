import { Module } from '@nestjs/common';
import { ConversationController } from './conversation.controller';
import { ConversationService } from './conversation.service';
import { EventsModule } from '../events/events.module';
import { EntitiesModule } from '../entities/entities.module';

@Module({
  imports: [
    EntitiesModule,
    EventsModule
  ],
  controllers: [ConversationController],
  providers: [ConversationService],
  exports: [ConversationService], // 给 MessageModule/WebhookModule 用
})
export class ConversationModule {}
