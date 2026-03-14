import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Message } from '../message/message.entity';
import { ConversationContextService } from './conversation-context.service';

@Module({
  imports: [TypeOrmModule.forFeature([Message])],
  providers: [ConversationContextService],
  exports: [ConversationContextService],
})
export class ConversationContextModule {}
