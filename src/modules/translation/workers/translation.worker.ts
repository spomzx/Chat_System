import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from 'src/infra/mq/queue.service';
import { QueueConfigService } from 'src/infra/mq/queue.config';
import { TranslationOrchestratorService } from '../services/translation-orchestrator.service';
import {
  QUEUE_NAMES,
  QUEUE_CONCURRENCY,
  TRANSLATION_JOB_TYPES,
} from 'src/infra/mq/queue.constants';
import { AiRouterRuntimeService } from 'src/modules/ai-router/ai-router-runtime.service';

/**
 * TranslationWorker - 异步处理翻译任务
 * 消费翻译队列，调用翻译编排服务处理任务
 */
@Injectable()
export class TranslationWorker implements OnModuleInit {
  private readonly logger = new Logger(TranslationWorker.name);
  private initialized = false;

  constructor(
    private readonly queueService: QueueService,
    private readonly queueConfigService: QueueConfigService,
    private readonly translationOrchestrator: TranslationOrchestratorService,
    private readonly aiRouterRuntimeService: AiRouterRuntimeService,
  ) {}

  /**
   * 模块初始化时自动初始化 worker（如果队列功能启用）
   */
  async onModuleInit(): Promise<void> {
    try {
      // 只有在队列功能启用时才初始化
      if (!this.queueConfigService.isTranslationQueueEnabled()) {
        this.logger.debug('Translation queue is disabled, worker not initialized');
        return;
      }

      await this.initialize();
    } catch (error) {
      this.logger.error('Failed during onModuleInit for TranslationWorker', error);
      // 不抛出异常，允许应用继续启动
    }
  }

  /**
   * 初始化 worker
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    try {
      this.queueService.registerWorker(
        QUEUE_NAMES.TRANSLATION,
        (job: any) => this.processTranslationJob(job),
        QUEUE_CONCURRENCY.TRANSLATION,
      );

      this.initialized = true;
      this.logger.log(
        `Translation worker initialized with concurrency ${QUEUE_CONCURRENCY.TRANSLATION}`,
      );
    } catch (error) {
      this.logger.error('Failed to initialize translation worker', error);
      throw error;
    }
  }

  /**
   * 处理翻译任务
   */
  private async processTranslationJob(job: any): Promise<void> {
    const { jobType, data } = job.data;
    const jobId = job.id;

    this.logger.log(
      `Processing translation job ${jobId} (type: ${jobType})`,
    );

    try {
      switch (jobType) {
        case TRANSLATION_JOB_TYPES.TRANSLATE_INBOUND:
          await this.handleTranslateInbound(data);
          break;

        case TRANSLATION_JOB_TYPES.TRANSLATE_OUTBOUND:
          await this.handleTranslateOutbound(data);
          break;

        default:
          throw new Error(`Unknown translation job type: ${jobType}`);
      }

      this.logger.log(`Translation job ${jobId} completed successfully`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Translation job ${jobId} failed: ${errorMsg}`,
        error,
      );
      // 重新抛出以触发 BullMQ 重试机制
      throw error;
    }
  }

  /**
   * 处理入站翻译（客户消息）
   */
  private async handleTranslateInbound(data: any): Promise<void> {
    const { messageId } = data;

    try {
      const result =
        await this.translationOrchestrator.processInboundTranslation(
          messageId,
        );

      void this.aiRouterRuntimeService
        .processInboundMessage(messageId)
        .catch((error) => {
          this.logger.error(
            `AI Router runtime hook failed for translated inbound message ${messageId}`,
            error,
          );
        });

      this.logger.debug(
        `Inbound translation completed for message ${messageId}`,
        { translatedText: result.translatedContent },
      );
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to translate inbound message ${messageId}: ${errorMsg}`,
        error,
      );
      throw error;
    }
  }

  /**
   * 处理出站翻译（系统回复）
   */
  private async handleTranslateOutbound(data: any): Promise<void> {
    const { messageId } = data;

    try {
      const result =
        await this.translationOrchestrator.processOutboundTranslation(
          messageId,
        );

      this.logger.debug(
        `Outbound translation completed for message ${messageId}`,
        { translatedText: result.translatedContent },
      );
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to translate outbound message ${messageId}: ${errorMsg}`,
        error,
      );
      throw error;
    }
  }
}
