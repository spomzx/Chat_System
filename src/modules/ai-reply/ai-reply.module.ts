import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Conversation } from '../conversation/conversation.entity';
import { Message } from '../message/message.entity';
import { TranslationModule } from '../translation/translation.module';
import { WebSocketModule } from '../websocket/websocket.module';
import { AiReplySuggestionService } from './ai-reply-suggestion.service';
import { AiReplySuggestionEntity } from './entities/ai-reply-suggestion.entity';
import { ProductReplyTemplateService } from './templates/product-reply-template.service';
import { OrderReplyTemplateService } from './templates/order-reply-template.service';
import { HumanHandoffTemplateService } from './templates/human-handoff-template.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, Message, AiReplySuggestionEntity]),
    forwardRef(() => TranslationModule),
    WebSocketModule,
  ],
  providers: [
    AiReplySuggestionService,
    ProductReplyTemplateService,
    OrderReplyTemplateService,
    HumanHandoffTemplateService,
  ],
  exports: [AiReplySuggestionService],
})
export class AiReplyModule {}
