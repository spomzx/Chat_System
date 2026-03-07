import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Conversation } from '../conversation/conversation.entity';
import { Message } from '../message/message.entity';
import { Analytics } from '../analytics/analytics.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, Message, Analytics]),
  ],
  exports: [
    TypeOrmModule,
  ],
})
export class EntitiesModule {}