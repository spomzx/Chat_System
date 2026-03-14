import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AutoReplyLog } from '../auto-reply/auto-reply-log.entity';
import { AiReplySuggestionEntity } from '../ai-reply/entities/ai-reply-suggestion.entity';
import { AiFeedbackController } from './ai-feedback.controller';
import { AiFeedbackService } from './ai-feedback.service';
import { AiReplyFeedbackEntity } from './entities/ai-reply-feedback.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiReplyFeedbackEntity,
      AiReplySuggestionEntity,
      AutoReplyLog,
    ]),
  ],
  controllers: [AiFeedbackController],
  providers: [AiFeedbackService],
  exports: [AiFeedbackService],
})
export class AiFeedbackModule {}