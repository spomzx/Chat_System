import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { AIChatService } from './ai-chat.service';
import { AIChatController } from './ai-chat.controller';
import { AIChatSession } from './entities/ai-chat-session.entity';
import { AIProvider } from './entities/ai-provider.entity';
import { AIKnowledgeBase } from './entities/ai-knowledge-base.entity';
import { AIIntent } from './entities/ai-intent.entity';
import { AISkill } from './entities/ai-skill.entity';
import { MessageModule } from '../message/message.module';
import { ConversationModule } from '../conversation/conversation.module';
import { TranslationModule } from '../translation/translation.module';
import { LogsModule } from '../logs/logs.module';
import { RabbitMQModule } from '../rabbitmq/rabbitmq.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AIChatSession,
      AIProvider,
      AIKnowledgeBase,
      AIIntent,
      AISkill,
    ]),
    ConfigModule,
    MessageModule,
    ConversationModule,
    TranslationModule,
    LogsModule,
    RabbitMQModule,
  ],
  controllers: [AIChatController],
  providers: [AIChatService],
  exports: [AIChatService],
})
export class AIChatModule {}
