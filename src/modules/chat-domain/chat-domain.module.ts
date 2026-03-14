import { Module } from '@nestjs/common';
import { ConversationModule } from '../conversation/conversation.module';
import { MessageModule } from '../message/message.module';
import { WebSocketModule } from '../websocket/websocket.module';
import { TranslationModule } from '../translation/translation.module';
import { EntitiesModule } from '../entities/entities.module';
import { DebugModule } from '../../common/debug/debug.module';
import { QueueModule } from '../../infra/mq/queue.module';
import { AiRouterModule } from '../ai-router/ai-router.module';
import { AiFeedbackModule } from '../ai-feedback/ai-feedback.module';
import { ChatConsoleController } from './chat-console.controller';
import {
  ConversationResolverService,
  UnifiedMessageFlowService,
} from './services';

@Module({
  imports: [
    EntitiesModule,
    ConversationModule,
    MessageModule,
    WebSocketModule,
    TranslationModule,
    AiRouterModule,
    AiFeedbackModule,
    DebugModule,
    QueueModule,
  ],
  controllers: [ChatConsoleController],
  providers: [ConversationResolverService, UnifiedMessageFlowService],
  exports: [
    ConversationModule,
    MessageModule,
    WebSocketModule,
    TranslationModule,
    ConversationResolverService,
    UnifiedMessageFlowService,
  ],
})
export class ChatDomainModule {}
