import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QueueService } from 'src/infra/mq/queue.service';
import { QueueConfigService } from 'src/infra/mq/queue.config';
import { Message } from 'src/modules/message/message.entity';
import { ChannelAdapterManager } from 'src/modules/message/channel.adapter.manager';
import { MessageStatus } from 'src/modules/chat-domain/contracts';
import {
  QUEUE_NAMES,
  QUEUE_CONCURRENCY,
  MESSAGE_SEND_JOB_TYPES,
} from 'src/infra/mq/queue.constants';

/**
 * MessageSendWorker - 异步处理消息发送任务
 * 消费消息发送队列，调用渠道适配器执行发送操作
 */
@Injectable()
export class MessageSendWorker implements OnModuleInit {
  private readonly logger = new Logger(MessageSendWorker.name);
  private initialized = false;

  constructor(
    private readonly queueService: QueueService,
    private readonly queueConfigService: QueueConfigService,
    private readonly channelAdapterManager: ChannelAdapterManager,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
  ) {}

  /**
   * 模块初始化时自动初始化 worker（如果队列功能启用）
   */
  async onModuleInit(): Promise<void> {
    try {
      // 只有在队列功能启用时才初始化
      if (!this.queueConfigService.isMessageSendQueueEnabled()) {
        this.logger.debug('Message send queue is disabled, worker not initialized');
        return;
      }

      await this.initialize();
    } catch (error) {
      this.logger.error('Failed during onModuleInit for MessageSendWorker', error);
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
        QUEUE_NAMES.MESSAGE_SEND,
        (job: any) => this.processMessageSendJob(job),
        QUEUE_CONCURRENCY.MESSAGE_SEND,
      );

      this.initialized = true;
      this.logger.log(
        `Message send worker initialized with concurrency ${QUEUE_CONCURRENCY.MESSAGE_SEND}`,
      );
    } catch (error) {
      this.logger.error('Failed to initialize message send worker', error);
      throw error;
    }
  }

  /**
   * 处理消息发送任务
   */
  private async processMessageSendJob(job: any): Promise<void> {
    const { jobType, data } = job.data;
    const jobId = job.id;

    this.logger.log(`Processing message send job ${jobId} (type: ${jobType})`);

    try {
      switch (jobType) {
        case MESSAGE_SEND_JOB_TYPES.SEND_OUTBOUND:
          await this.handleSendOutbound(data);
          break;

        default:
          throw new Error(`Unknown message send job type: ${jobType}`);
      }

      this.logger.log(`Message send job ${jobId} completed successfully`);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Message send job ${jobId} failed: ${errorMsg}`,
        error,
      );
      // 重新抛出以触发 BullMQ 重试机制
      throw error;
    }
  }

  /**
   * 处理出站消息发送
   */
  private async handleSendOutbound(data: any): Promise<void> {
    const { messageId, conversationId, channelType, targetId, content } = data;

    try {
      // 获取消息记录
      const message = await this.messageRepository.findOne({
        where: { id: messageId },
      });

      if (!message) {
        throw new Error(`Message ${messageId} not found`);
      }

      // 获取渠道适配器并发送消息
      const adapter = this.channelAdapterManager.getAdapter(channelType);
      if (!adapter) {
        throw new Error(`Adapter not found for channel: ${channelType}`);
      }

      const rawPayload = message.rawPayload || {};
      const sendResult = await adapter.sendMessage({
        storeId: targetId,
        conversationId,
        text: content,
        customerId: message.customerId,
        externalMessageId: (rawPayload as any).replyToMessageId,
        metadata: (rawPayload as any).metadata,
      });

      if (!sendResult.ok) {
        // 更新消息状态为失败
        message.status = MessageStatus.FAILED;
        message.rawPayload = {
          ...(message.rawPayload || {}),
          sendError: sendResult.error ? String(sendResult.error) : 'send_failed',
        };
        await this.messageRepository.save(message);
        throw new Error(
          `Send failed: ${sendResult.error || 'send_failed'}`,
        );
      }

      // 更新消息状态为已发送
      message.status = MessageStatus.SENT;
      message.rawPayload = {
        ...(message.rawPayload || {}),
        externalMessageId: sendResult.externalMessageId || undefined,
      };
      await this.messageRepository.save(message);

      this.logger.debug(
        `Outbound message ${messageId} sent successfully`,
        {
          externalId: sendResult.externalMessageId,
          channelType,
        },
      );
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to send outbound message ${messageId}: ${errorMsg}`,
        error,
      );
      throw error;
    }
  }
}
