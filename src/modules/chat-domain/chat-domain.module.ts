import { Module } from '@nestjs/common';
import { ConversationModule } from '../conversation/conversation.module';
import { MessageModule } from '../message/message.module';
import { WebSocketModule } from '../websocket/websocket.module';
import { TranslationModule } from '../translation/translation.module';
import { EntitiesModule } from '../entities/entities.module';
import { DebugModule } from '../../common/debug/debug.module';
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
    DebugModule,
  ],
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
