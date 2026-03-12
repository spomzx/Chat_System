import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, ConnectionOptions } from 'bullmq';
import { QueueConfigService } from './queue.config';
import {
  QUEUE_NAMES,
  QUEUE_RETRY_CONFIG,
  QUEUE_CONCURRENCY,
} from './queue.constants';

/**
 * Queue Service - 管理 BullMQ 队列生命周期
 * 负责创建、初始化和销毁队列及 worker
 */
@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private queues: Map<string, Queue> = new Map();
  private workers: Map<string, Worker[]> = new Map();
  private localProcessors: Map<string, (job: any) => Promise<any>> = new Map();
  private redisConnection: ConnectionOptions;

  constructor(private readonly queueConfigService: QueueConfigService) {
    this.redisConnection = queueConfigService.getRedisConnection();
  }

  async onModuleInit(): Promise<void> {
    try {
      if (this.queueConfigService.isLocalQueueMode()) {
        this.logger.warn('Queue service is running in local in-memory mode');
        return;
      }

      // 初始化翻译队列
      if (this.queueConfigService.isTranslationQueueEnabled()) {
        this.createQueue(
          QUEUE_NAMES.TRANSLATION,
          QUEUE_RETRY_CONFIG.TRANSLATION,
        );
        this.logger.log('Translation queue initialized');
      }

      // 初始化消息发送队列
      if (this.queueConfigService.isMessageSendQueueEnabled()) {
        this.createQueue(
          QUEUE_NAMES.MESSAGE_SEND,
          QUEUE_RETRY_CONFIG.MESSAGE_SEND,
        );
        this.logger.log('Message send queue initialized');
      }

      this.logger.log('Queue service initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize queue service', error);
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.closeAll();
      this.logger.log('Queue service closed successfully');
    } catch (error) {
      this.logger.error('Error closing queue service', error);
    }
  }

  /**
   * 创建队列实例
   */
  private createQueue(
    queueName: string,
    retryConfig: any,
  ): Queue {
    if (this.queues.has(queueName)) {
      return this.queues.get(queueName)!;
    }

    const queue = new Queue(queueName, {
      connection: this.redisConnection,
      defaultJobOptions: {
        attempts: retryConfig.maxAttempts || 3,
        backoff: retryConfig.backoff || { type: 'exponential', delay: 2000 },
        removeOnComplete: true, // 完成后自动删除
        removeOnFail: false, // 失败时保留便于调试
      },
    });

    this.queues.set(queueName, queue);
    this.logger.debug(`Queue '${queueName}' created`);
    return queue;
  }

  /**
   * 获取队列实例
   */
  getQueue(queueName: string): Queue | undefined {
    return this.queues.get(queueName);
  }

  /**
   * 发送任务到队列
   */
  async addJob<T = any>(
    queueName: string,
    jobName: string,
    data: T,
    options?: any,
  ): Promise<void> {
    if (this.queueConfigService.isLocalQueueMode()) {
      const processor = this.localProcessors.get(queueName);
      if (!processor) {
        throw new Error(`Local processor for queue '${queueName}' not found`);
      }
      const localJob = {
        id: `local_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
        name: jobName,
        data,
        opts: options,
      };
      this.logger.debug(
        `Local queue job '${jobName}' added to queue '${queueName}' (id: ${localJob.id})`,
      );
      await processor(localJob);
      return;
    }

    const queue = this.getQueue(queueName);
    if (!queue) {
      throw new Error(`Queue '${queueName}' not found`);
    }

    try {
      await queue.add(jobName, data, options);
      this.logger.debug(`Job '${jobName}' added to queue '${queueName}'`);
    } catch (error) {
      this.logger.error(
        `Failed to add job '${jobName}' to queue '${queueName}'`,
        error,
      );
      throw error;
    }
  }

  /**
   * 注册 Worker 处理器
   */
  registerWorker<T = any>(
    queueName: string,
    processor: (job: any) => Promise<T>,
    concurrency: number = 1,
  ): Worker {
    if (this.queueConfigService.isLocalQueueMode()) {
      this.localProcessors.set(queueName, processor as any);
      this.logger.debug(
        `Local worker registered for queue '${queueName}' with concurrency ${concurrency}`,
      );

      const localWorker = {
        close: async () => {
          this.localProcessors.delete(queueName);
        },
        on: () => localWorker,
      } as unknown as Worker;

      return localWorker;
    }

    const worker = new Worker(queueName, processor, {
      connection: this.redisConnection,
      concurrency,
    });

    if (!this.workers.has(queueName)) {
      this.workers.set(queueName, []);
    }
    this.workers.get(queueName)!.push(worker);

    worker.on('completed', (job: any) => {
      this.logger.debug(`Job ${job.id} completed in queue '${queueName}'`);
    });

    worker.on('failed', (job: any, err: any) => {
      this.logger.error(
        `Job ${job?.id} failed in queue '${queueName}': ${err.message}`,
      );
    });

    this.logger.debug(
      `Worker registered for queue '${queueName}' with concurrency ${concurrency}`,
    );
    return worker;
  }

  /**
   * 获取队列统计信息
   */
  async getQueueStats(queueName: string): Promise<any> {
    if (this.queueConfigService.isLocalQueueMode()) {
      return {
        waiting: 0,
        active: 0,
        completed: 0,
        failed: 0,
        delayed: 0,
        mode: 'local',
      };
    }

    const queue = this.getQueue(queueName);
    if (!queue) {
      return null;
    }

    return {
      waiting: await queue.getWaitingCount(),
      active: await queue.getActiveCount(),
      completed: await queue.getCompletedCount(),
      failed: await queue.getFailedCount(),
      delayed: await queue.getDelayedCount(),
    };
  }

  /**
   * 关闭所有队列和 worker
   */
  async closeAll(): Promise<void> {
    if (this.queueConfigService.isLocalQueueMode()) {
      this.localProcessors.clear();
      this.workers.clear();
      this.queues.clear();
      return;
    }

    // 关闭所有 worker
    for (const [queueName, workerList] of this.workers.entries()) {
      for (const worker of workerList) {
        await worker.close();
      }
      this.logger.debug(`Workers for queue '${queueName}' closed`);
    }
    this.workers.clear();

    // 关闭所有队列
    for (const [queueName, queue] of this.queues.entries()) {
      await queue.close();
      this.logger.debug(`Queue '${queueName}' closed`);
    }
    this.queues.clear();
  }
}
