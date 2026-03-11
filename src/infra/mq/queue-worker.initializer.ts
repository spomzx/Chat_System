import
 { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TranslationWorker } from 'src/modules/translation/workers/translation.worker';
import { MessageSendWorker } from 'src/modules/webhook/workers/message-send.worker';

/**
 * Queue Worker Initializer - 应用启动时初始化所有 workers
 */
@Injectable()
export class QueueWorkerInitializer implements OnModuleInit {
  private readonly logger = new Logger(QueueWorkerInitializer.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly translationWorker: TranslationWorker,
    private readonly messageSendWorker: MessageSendWorker,
  ) {}

  async onModuleInit(): Promise<void> {
    this.logger.log('Initializing queue workers...');

    try {
      // 初始化翻译 worker（如果功能启用）
      if (this.configService.get<boolean>('FEATURE_TRANSLATION_QUEUE')) {
        await this.translationWorker.initialize();
        this.logger.log('Translation worker initialized');
      }

      // 初始化消息发送 worker（如果功能启用）
      if (this.configService.get<boolean>('FEATURE_SEND_QUEUE')) {
        await this.messageSendWorker.initialize();
        this.logger.log('Message send worker initialized');
      }

      this.logger.log('Queue workers initialization completed');
    } catch (error) {
      this.logger.error('Failed to initialize queue workers', error);
      // 不阻止应用启动，记录错误并继续
      // 这样可以确保应用即使 queue 初始化失败也能继续运行（同步 fallback 模式）
    }
  }
}
