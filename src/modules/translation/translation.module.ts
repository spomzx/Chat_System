import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TranslationService } from './translation.service';
import { TranslationController } from './translation.controller';
import { Message } from '../message/message.entity';
import { Conversation } from '../conversation/conversation.entity';
import { TranslationRecord } from './entities/translation-record.entity';
import { QueueModule } from 'src/infra/mq/queue.module';
import { AiRouterModule } from '../ai-router/ai-router.module';
import {
  DefaultTranslationProviderService,
  TranslationOrchestratorService,
  TranslationProviderFactory,
} from './services';
import { TranslationWorker } from './workers/translation.worker';

@Module({
  imports: [
    TypeOrmModule.forFeature([Message, Conversation, TranslationRecord]),
    QueueModule,
    AiRouterModule,
  ],
  controllers: [TranslationController],
  providers: [
    TranslationService,
    DefaultTranslationProviderService,
    TranslationProviderFactory,
    TranslationOrchestratorService,
    TranslationWorker,
  ],
  exports: [
    TranslationService,
    TranslationProviderFactory,
    TranslationOrchestratorService,
    TranslationWorker,
  ],
})
export class TranslationModule {}
