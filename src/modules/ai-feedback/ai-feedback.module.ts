import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiRouterLog } from '../ai-router/entities/ai-router-log.entity';
import { AutoReplyLog } from '../auto-reply/auto-reply-log.entity';
import { AiReplySuggestionEntity } from '../ai-reply/entities/ai-reply-suggestion.entity';
import { Message } from '../message/message.entity';
import { ProductKnowledge } from '../product-knowledge/entities/product-knowledge.entity';
import { AiFeedbackAnalyticsService } from './ai-feedback-analytics.service';
import { AiFeedbackController } from './ai-feedback.controller';
import { AiFeedbackService } from './ai-feedback.service';
import { AiReplyFeedbackEntity } from './entities/ai-reply-feedback.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiReplyFeedbackEntity,
      AiReplySuggestionEntity,
      AutoReplyLog,
      AiRouterLog,
      ProductKnowledge,
      Message,
    ]),
  ],
  controllers: [AiFeedbackController],
  providers: [AiFeedbackService, AiFeedbackAnalyticsService],
  exports: [AiFeedbackService, AiFeedbackAnalyticsService],
})
export class AiFeedbackModule {}