import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QueueService } from 'src/infra/mq/queue.service';
import { QueueConfigService } from 'src/infra/mq/queue.config';
import { Message } from 'src/modules/message/message.entity';
import { ChannelAdapterManager } from 'src/modules/message/channel.adapter.manager';
import { MessageStatus } from 'src/modules/chat-domain/contracts';
import { WebSocketGatewayService } from 'src/modules/websocket/websocket.gateway';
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
    private readonly websocketGatewayService: WebSocketGatewayService,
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

  private appendStatusHistory(message: Message, status: MessageStatus): void {
    const rawPayload = {
      ...(message.rawPayload || {}),
    } as Record<string, unknown>;
    const history = Array.isArray(rawPayload.statusHistory)
      ? (rawPayload.statusHistory as Array<Record<string, unknown>>)
      : [];
    rawPayload.statusHistory = [
      ...history,
      {
        status,
        at: new Date().toISOString(),
      },
    ];
    message.rawPayload = rawPayload;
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
    const messageId = String(data?.messageId || '').trim();
    const outbound = data?.outboundMessage || {};

    const conversationId = String(
      outbound?.conversationId || data?.conversationId || '',
    ).trim();
    const channelType = String(outbound?.channelType || data?.channelType || '').trim();
    const targetId = String(
      outbound?.channelAccountId || data?.targetId || '',
    ).trim();
    const content = String(
      outbound?.translatedContent || data?.content || '',
    ).trim();
    const customerId = String(outbound?.customerId || data?.customerId || '').trim() || undefined;
    const metadata = {
      ...(outbound?.metadata || {}),
      requestedAt: data?.requestedAt,
      outboundMessage: outbound,
    };
    const sendIdempotencyKey =
      String(data?.sendIdempotencyKey || '').trim() ||
      `${messageId}:${channelType}:${targetId || 'unknown'}`;
    const now = new Date();
    const lockSeconds = 120;
    const lockUntil = new Date(now.getTime() + lockSeconds * 1000);

    try {
      // 获取消息记录
      const message = await this.messageRepository.findOne({
        where: { id: messageId },
      });

      if (!message) {
        throw new Error(`Message ${messageId} not found`);
      }

      if (message.status === MessageStatus.SENT || message.isSentSuccess) {
        this.logger.warn(
          `Idempotent outbound skip (already sent), messageId=${messageId}, key=${sendIdempotencyKey}`,
        );
        return;
      }

      const lockAcquireResult = await this.messageRepository
        .createQueryBuilder()
        .update(Message)
        .set({
          status: MessageStatus.SENDING,
          sendLockUntil: lockUntil,
        })
        .where('id = :id', { id: messageId })
        .andWhere('(sendLockUntil IS NULL OR sendLockUntil <= :now)', { now })
        .andWhere('(status != :sent OR isSentSuccess IS NOT TRUE)', {
          sent: MessageStatus.SENT,
        })
        .execute();

      if (!lockAcquireResult.affected) {
        const latest = await this.messageRepository.findOne({
          where: { id: messageId },
        });
        if (latest && (latest.status === MessageStatus.SENT || latest.isSentSuccess)) {
          this.logger.warn(
            `Idempotent outbound skip (already sent after lock race), messageId=${messageId}, key=${sendIdempotencyKey}`,
          );
          return;
        }
        this.logger.warn(
          `Idempotent outbound skip (in-flight lock), messageId=${messageId}, key=${sendIdempotencyKey}`,
        );
        return;
      }

      message.status = MessageStatus.SENDING;
      message.sendLockUntil = lockUntil;
      message.rawPayload = {
        ...(message.rawPayload || {}),
        sendRequestedAt: data?.requestedAt || new Date().toISOString(),
        sendIdempotencyKey,
      };
      this.appendStatusHistory(message, MessageStatus.SENDING);
      await this.messageRepository.save(message);

      const sendingEvent = {
        conversationId,
        messageId,
        direction: String(message.direction || message.type || 'OUT'),
        status: MessageStatus.SENDING,
        isSentSuccess: false,
      };
      this.websocketGatewayService.sendToConversation(
        conversationId,
        'message_status_changed',
        sendingEvent,
      );
      this.websocketGatewayService.broadcastToAgents(
        'message_status_changed',
        sendingEvent,
      );

      // 获取渠道适配器并发送消息
      const adapter = this.channelAdapterManager.getAdapter(channelType);
      if (!adapter) {
        throw new Error(`Adapter not found for channel: ${channelType}`);
      }

      const rawPayload = message.rawPayload || {};
      const sendResult = await adapter.sendMessage({
        messageId,
        storeId: targetId,
        conversationId,
        text: content,
        customerId,
        externalMessageId:
          String(outbound?.replyToMessageId || (rawPayload as any).replyToMessageId || '').trim() ||
          undefined,
        targetLanguage:
          String(outbound?.targetLanguage || '').trim() || undefined,
        originalContent:
          String(outbound?.originalContent || '').trim() || undefined,
        translatedContent:
          String(outbound?.translatedContent || '').trim() || undefined,
        translationProvider:
          String(outbound?.translationProvider || '').trim() || undefined,
        metadata,
      });

      if (!sendResult.ok) {
        // 更新消息状态为失败
        message.status = MessageStatus.FAILED;
        message.isSentSuccess = false;
        message.sendLockUntil = null;
        message.errorMessage =
          sendResult.errorMessage ||
          (sendResult.error ? String(sendResult.error) : 'send_failed');
        message.rawPayload = {
          ...(message.rawPayload || {}),
          sendError:
            sendResult.errorMessage ||
            (sendResult.error ? String(sendResult.error) : 'send_failed'),
          providerResponse: sendResult.providerResponse,
          sendRawResponse: sendResult.rawResponse,
        };
        this.appendStatusHistory(message, MessageStatus.FAILED);
        await this.messageRepository.save(message);

        this.websocketGatewayService.sendToConversation(
          conversationId,
          'message_status_changed',
          {
            conversationId,
            messageId,
            direction: String(message.direction || message.type || 'OUT'),
            status: MessageStatus.FAILED,
            isSentSuccess: false,
            errorMessage: message.errorMessage,
          },
        );
        this.websocketGatewayService.broadcastToAgents('message_status_changed', {
          conversationId,
          messageId,
          direction: String(message.direction || message.type || 'OUT'),
          status: MessageStatus.FAILED,
          isSentSuccess: false,
          errorMessage: message.errorMessage,
        });
        throw new Error(
          `Send failed: ${sendResult.errorMessage || sendResult.error || 'send_failed'}`,
        );
      }

      // 更新消息状态为已发送
      message.status = MessageStatus.SENT;
      message.isSentSuccess = true;
      message.sentAt = new Date();
      message.sendLockUntil = null;
      message.errorMessage = undefined;
      message.rawPayload = {
        ...(message.rawPayload || {}),
        externalMessageId: sendResult.externalMessageId || undefined,
        providerResponse: sendResult.providerResponse,
        sendRawResponse: sendResult.rawResponse,
      };
      this.appendStatusHistory(message, MessageStatus.SENT);
      await this.messageRepository.save(message);

      this.websocketGatewayService.sendToConversation(
        conversationId,
        'message_status_changed',
        {
          conversationId,
          messageId,
          direction: String(message.direction || message.type || 'OUT'),
          status: MessageStatus.SENT,
          isSentSuccess: true,
          sentAt: message.sentAt?.toISOString() || null,
          externalMessageId: sendResult.externalMessageId || null,
        },
      );
      this.websocketGatewayService.broadcastToAgents('message_status_changed', {
        conversationId,
        messageId,
        direction: String(message.direction || message.type || 'OUT'),
        status: MessageStatus.SENT,
        isSentSuccess: true,
        sentAt: message.sentAt?.toISOString() || null,
        externalMessageId: sendResult.externalMessageId || null,
      });

      this.logger.debug(
        `Outbound message ${messageId} sent successfully`,
        {
          externalId: sendResult.externalMessageId,
          channelType,
        },
      );
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      await this.messageRepository
        .createQueryBuilder()
        .update(Message)
        .set({ sendLockUntil: null })
        .where('id = :id', { id: messageId })
        .execute();
      this.logger.error(
        `Failed to send outbound message ${messageId}: ${errorMsg}`,
        error,
      );
      throw error;
    }
  }
}
