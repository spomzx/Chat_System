import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductKnowledgeModule } from '../product-knowledge/product-knowledge.module';
import { OrderModule } from '../order/order.module';
import { AiReplyModule } from '../ai-reply/ai-reply.module';
import { AutoReplyEngineModule } from '../auto-reply/auto-reply.module';
import { SafetyModule } from '../safety/safety.module';
import { Message } from '../message/message.entity';
import { WebSocketModule } from '../websocket/websocket.module';
import { ConversationContextModule } from '../conversation-context/conversation-context.module';
import { AiRouterController } from './ai-router.controller';
import { AiRouterRuntimeService } from './ai-router-runtime.service';
import { AiRouterService } from './ai-router.service';
import { AiRouterLog } from './entities/ai-router-log.entity';
import { IntentClassifierService } from './strategies/intent-classifier.service';
import { RuleRouterService } from './strategies/rule-router.service';
import { KnowledgeSearchTool } from './tools/knowledge-search.tool';
import { OrderLookupTool } from './tools/order-lookup.tool';

@Module({
  imports: [
    TypeOrmModule.forFeature([Message, AiRouterLog]),
    ProductKnowledgeModule,
    OrderModule,
    AiReplyModule,
    AutoReplyEngineModule,
    SafetyModule,
    WebSocketModule,
    ConversationContextModule,
  ],
  controllers: [AiRouterController],
  providers: [
    AiRouterService,
    AiRouterRuntimeService,
    IntentClassifierService,
    RuleRouterService,
    KnowledgeSearchTool,
    OrderLookupTool,
  ],
  exports: [AiRouterService, AiRouterRuntimeService],
})
export class AiRouterModule {}
