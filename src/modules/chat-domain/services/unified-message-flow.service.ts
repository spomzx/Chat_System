import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { DebugService } from '../../../common/debug/debug.service';
import { ConversationService } from '../../conversation/conversation.service';
import { Message } from '../../message/message.entity';
import { ChannelAdapterManager } from '../../message/channel.adapter.manager';
import { TranslationOrchestratorService } from '../../translation/services';
import { WebSocketGatewayService } from '../../websocket/websocket.gateway';
import { QueueService } from '../../../infra/mq/queue.service';
import {
  QUEUE_NAMES,
  TRANSLATION_JOB_TYPES,
  MESSAGE_SEND_JOB_TYPES,
} from '../../../infra/mq/queue.constants';
import {
  MessageStatus,
  UnifiedInboundMessage,
  UnifiedOutboundMessage,
} from '../contracts';
import { ConversationResolverService } from './conversation-resolver.service';
import { AiRouterRuntimeService } from '../../ai-router/ai-router-runtime.service';

@Injectable()
export class UnifiedMessageFlowService {
  private readonly logger = new Logger(UnifiedMessageFlowService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly resolver: ConversationResolverService,
    private readonly conversationService: ConversationService,
    private readonly translationOrchestratorService: TranslationOrchestratorService,
    private readonly websocketGatewayService: WebSocketGatewayService,
    private readonly channelAdapterManager: ChannelAdapterManager,
    private readonly queueService: QueueService,
    private readonly debugService: DebugService,
    private readonly aiRouterRuntimeService: AiRouterRuntimeService,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
  ) {}

  async handleInboundMessage(input: UnifiedInboundMessage): Promise<{
    conversationId: string;
    messageId: string;
    isNewConversation: boolean;
    resolutionStrategy: string;
    status: MessageStatus;
  }> {
    this.assertInboundInput(input);

    const messageId =
      String(input.externalMessageId || '').trim() || this.generateMessageId('in');

    if (String(input.externalMessageId || '').trim()) {
      const duplicate = await this.messageRepository.findOne({
        where: {
          externalMessageId: String(input.externalMessageId || '').trim(),
          channel: String(input.channelType || '').trim(),
          storeId: String(input.channelAccountId || '').trim(),
        },
      });

      if (duplicate) {
        this.debugService.log({
          stage: 'unified_inbound_idempotent_hit',
          conversationId: duplicate.conversationId,
          messageId: duplicate.id,
          input: {
            externalMessageId: input.externalMessageId,
            channelType: input.channelType,
            channelAccountId: input.channelAccountId,
          },
          decision: { skipped: true },
          output: { status: duplicate.status },
        });

        return {
          conversationId: duplicate.conversationId,
          messageId: duplicate.id,
          isNewConversation: false,
          resolutionStrategy: 'idempotent_skip',
          status: (duplicate.status as MessageStatus) || MessageStatus.DISPLAY_READY,
        };
      }
    }

    const resolved = await this.resolver.resolveConversation(input);
    const conversation = resolved.conversation;

    await this.conversationService.appendMessage(
      conversation.id,
      {
        id: messageId,
        role: 'user',
        type: 'IN',
        direction: 'IN',
        senderRole: 'user',
        text: String(input.content || '').trim(),
        ts: new Date(input.timestamp).getTime(),
        createdAt: new Date(input.timestamp).toISOString(),
        channel: input.channelType,
        storeId: input.channelAccountId,
        customerId: input.externalCustomerId || undefined,
        customerDisplayName: input.senderName || undefined,
        language: input.detectedLanguage || undefined,
        originalContent: String(input.content || '').trim(),
        originalLanguage: input.detectedLanguage || undefined,
        displayContentUserLang: String(input.content || '').trim(),
        translatedTargetLanguage: 'zh-CN',
        translationStatus: 'pending',
        isTranslationChecked: false,
        externalMessageId: input.externalMessageId,
        status: MessageStatus.RECEIVED,
        receivedAt: new Date(input.timestamp),
        rawPayload: {
          unifiedInboundMessage: input,
          channelAccountId: input.channelAccountId,
          senderId: input.senderId,
          senderType: input.senderType,
          contentType: input.contentType,
          displayContentUserLang: input.content,
          originalContent: input.content,
          originalLanguage: input.detectedLanguage || undefined,
          translatedTargetLanguage: 'zh-CN',
        },
      },
      true,
    );

    await this.markMessageStatus(messageId, MessageStatus.STORED);

    const translated = await this.queueTranslationJob({
      messageId,
      purpose: 'inbound',
    });

    await this.markMessageStatus(messageId, MessageStatus.DISPLAY_READY, {
      displayContentZh: translated.translatedContent,
      displayContentUserLang: input.content,
      translationProvider: translated.translationProvider,
      translationStatus: translated.translationStatus,
      translatedTargetLanguage: translated.targetLanguage,
      originalLanguage: translated.sourceLanguage,
    });

    this.websocketGatewayService.sendToConversation(
      conversation.id,
      'conversation_message_display_ready',
      {
        conversationId: conversation.id,
        messageId,
        direction: 'IN',
        status: MessageStatus.DISPLAY_READY,
      },
    );
    this.websocketGatewayService.sendToConversation(
      conversation.id,
      'message_display_ready',
      {
        conversationId: conversation.id,
        messageId,
        direction: 'IN',
        status: MessageStatus.DISPLAY_READY,
      },
    );
    this.websocketGatewayService.broadcastToAgents(
      'conversation_message_display_ready',
      {
        conversationId: conversation.id,
        messageId,
        direction: 'IN',
        status: MessageStatus.DISPLAY_READY,
      },
    );
    this.websocketGatewayService.broadcastToAgents('message_display_ready', {
      conversationId: conversation.id,
      messageId,
      direction: 'IN',
      status: MessageStatus.DISPLAY_READY,
    });

    // Router never blocks message display; failures are isolated in runtime service.
    void this.aiRouterRuntimeService
      .processInboundMessage(messageId)
      .catch((error) => {
        this.logger.error(
          `AI Router runtime hook failed for inbound message ${messageId}`,
          error,
        );
      });

    this.debugService.log({
      stage: 'unified_inbound_processed',
      conversationId: conversation.id,
      messageId,
      input: {
        channelType: input.channelType,
        channelAccountId: input.channelAccountId,
      },
      decision: {
        isNewConversation: resolved.isNewConversation,
        strategy: resolved.resolutionStrategy,
      },
      output: {
        status: MessageStatus.DISPLAY_READY,
      },
    });

    return {
      conversationId: conversation.id,
      messageId,
      isNewConversation: resolved.isNewConversation,
      resolutionStrategy: resolved.resolutionStrategy,
      status: MessageStatus.DISPLAY_READY,
    };
  }

  async handleAgentReply(input: {
    conversationId: string;
    agentId: string;
    originalContent: string;
    contentType?: string;
    translationProvider?: string;
    replyToMessageId?: string;
  }): Promise<{
    messageId: string;
    outbound: UnifiedOutboundMessage;
    status: MessageStatus;
    sendResult: {
      ok: boolean;
      queued?: boolean;
      externalMessageId?: string;
      error?: unknown;
      errorMessage?: string;
    };
  }> {
    const conversationId = String(input.conversationId || '').trim();
    const agentId = String(input.agentId || '').trim();
    const originalContent = String(input.originalContent || '').trim();

    if (!conversationId || !agentId || !originalContent) {
      throw new BadRequestException(
        'conversationId, agentId and originalContent are required',
      );
    }

    const conversation = await this.conversationService.getConversationById(
      conversationId,
    );

    const messageId = this.generateMessageId('out');
    await this.conversationService.appendMessage(
      conversationId,
      {
        id: messageId,
        role: 'agent',
        type: 'OUT',
        direction: 'OUT',
        senderRole: 'agent',
        text: originalContent,
        ts: Date.now(),
        createdAt: new Date().toISOString(),
        channel: String(conversation?.channel || 'tiktok').trim(),
        storeId: String(conversation?.storeId || '').trim() || undefined,
        customerId: String(conversation?.customerId || '').trim() || undefined,
        language: 'zh-CN',
        originalContent,
        originalLanguage: 'zh-CN',
        displayContentZh: originalContent,
        translationStatus: 'pending',
        isTranslationChecked: false,
        status: MessageStatus.REPLIED,
        rawPayload: {
          senderId: agentId,
          contentType: String(input.contentType || 'text').trim(),
          originalContent,
          originalLanguage: 'zh-CN',
        },
      },
      false,
    );

    await this.markMessageStatus(messageId, MessageStatus.REPLIED);

    const translation = await this.queueTranslationJob({
      messageId,
      purpose: 'outbound',
    });

    const outbound: UnifiedOutboundMessage = {
      channelType: String(conversation?.channel || 'tiktok').trim(),
      channelAccountId: String(conversation?.storeId || '').trim(),
      conversationId,
      customerId: String(conversation?.customerId || '').trim(),
      targetLanguage: translation.targetLanguage,
      contentType: String(input.contentType || 'text').trim(),
      originalContent,
      translatedContent: translation.translatedContent,
      translationProvider: translation.translationProvider,
      replyToMessageId: input.replyToMessageId,
      metadata: {
        agentId,
      },
    };

    const sendResult = await this.queueSendJob(outbound, messageId);
    const outboundStatus = sendResult.queued
      ? MessageStatus.SENDING
      : sendResult.ok
        ? MessageStatus.SENT
        : MessageStatus.FAILED;

    this.websocketGatewayService.sendToConversation(
      conversationId,
      'conversation_message_display_ready',
      {
        conversationId,
        messageId,
        direction: 'OUT',
        status: outboundStatus,
      },
    );
    this.websocketGatewayService.sendToConversation(
      conversationId,
      'message_display_ready',
      {
        conversationId,
        messageId,
        direction: 'OUT',
        status: outboundStatus,
      },
    );
    this.websocketGatewayService.broadcastToAgents(
      'conversation_message_display_ready',
      {
        conversationId,
        messageId,
        direction: 'OUT',
        status: outboundStatus,
      },
    );
    this.websocketGatewayService.broadcastToAgents('message_display_ready', {
      conversationId,
      messageId,
      direction: 'OUT',
      status: outboundStatus,
    });

    return {
      messageId,
      outbound,
      status: outboundStatus,
      sendResult,
    };
  }

  async markMessageStatus(
    messageId: string,
    status: MessageStatus,
    extra?: Record<string, unknown>,
  ): Promise<void> {
    const message = await this.messageRepository.findOne({ where: { id: messageId } });
    if (!message) {
      return;
    }

    const rawPayload = {
      ...(message.rawPayload || {}),
      ...(extra || {}),
    } as Record<string, unknown>;

    const history = Array.isArray(rawPayload.statusHistory)
      ? (rawPayload.statusHistory as unknown[])
      : [];
    rawPayload.statusHistory = [
      ...history,
      {
        status,
        at: new Date().toISOString(),
      },
    ];

    message.status = status;
    if (status === MessageStatus.SENT) {
      message.sentAt = new Date();
      message.isSentSuccess = true;
      message.errorMessage = undefined;
    }
    if (status === MessageStatus.FAILED) {
      message.isSentSuccess = false;
      if (extra?.sendError) {
        message.errorMessage = String(extra.sendError);
      }
    }
    message.rawPayload = rawPayload;
    await this.messageRepository.save(message);

    const statusEvent = {
      conversationId: message.conversationId,
      messageId: message.id,
      direction:
        String(message.direction || message.type || '').trim() || undefined,
      status,
    };

    this.websocketGatewayService.sendToConversation(
      message.conversationId,
      'message_status_changed',
      statusEvent,
    );
    this.websocketGatewayService.broadcastToAgents(
      'message_status_changed',
      statusEvent,
    );
  }

  async queueTranslationJob(input: {
    messageId: string;
    purpose: 'inbound' | 'outbound';
  }): Promise<{
    translatedContent: string;
    translationProvider: string;
    translationStatus: string;
    sourceLanguage: string;
    targetLanguage: string;
  }> {
    await this.markMessageStatus(input.messageId, MessageStatus.QUEUED_FOR_TRANSLATION);
    await this.markMessageStatus(input.messageId, MessageStatus.TRANSLATING);

    const queueEnabled = this.configService.get<boolean>('FEATURE_TRANSLATION_QUEUE');

    // 异步队列模式：将任务发送到队列，worker 负责处理并更新状态
    if (queueEnabled) {
      try {
        const message = await this.messageRepository.findOne({
          where: { id: input.messageId },
        });

        if (!message) {
          throw new Error(`Message ${input.messageId} not found`);
        }

        // 获取消息必要信息用于队列任务
        const rawPayload = message.rawPayload || {};
        const sourceLanguage = (rawPayload.originalLanguage || 'auto') as string;
        const conversationId = message.conversationId;

        // 发送异步任务到翻译队列
        await this.queueService.addJob(QUEUE_NAMES.TRANSLATION, 'process_job', {
          jobType:
            input.purpose === 'inbound'
              ? TRANSLATION_JOB_TYPES.TRANSLATE_INBOUND
              : TRANSLATION_JOB_TYPES.TRANSLATE_OUTBOUND,
          data: {
            messageId: input.messageId,
            conversationId,
            originalText: message.text,
            sourceLanguage,
            targetLanguage: 'zh-CN',
          },
        });

        this.logger.log(
          `Translation job queued (async) for message ${input.messageId}`,
        );

        // 返回占位符结果，实际翻译由 worker 执行并更新状态
        return {
          translatedContent: message.text, // 返回原始内容作为占位符
          translationProvider: 'queued',
          translationStatus: 'queued',
          sourceLanguage: sourceLanguage,
          targetLanguage: 'zh-CN',
        };
      } catch (error) {
        this.logger.error(
          `Failed to queue translation job for message ${input.messageId}`,
          error,
        );
        // fallback 至同步模式
        return this.executeTranslationSync(input.messageId, input.purpose);
      }
    }

    // 同步模式：直接执行翻译并更新状态
    return this.executeTranslationSync(input.messageId, input.purpose);
  }

  /**
   * 同步执行翻译（fallback 模式或 feature flag 禁用时使用）
   */
  private async executeTranslationSync(
    messageId: string,
    purpose: 'inbound' | 'outbound',
  ): Promise<{
    translatedContent: string;
    translationProvider: string;
    translationStatus: string;
    sourceLanguage: string;
    targetLanguage: string;
  }> {
    try {
      const result =
        purpose === 'inbound'
          ? await this.translationOrchestratorService.processInboundTranslation(
              messageId,
            )
          : await this.translationOrchestratorService.processOutboundTranslation(
              messageId,
            );

      await this.markMessageStatus(messageId, MessageStatus.TRANSLATED, {
        translatedTargetLanguage: result.targetLanguage,
        translatedContent: result.translatedContent,
        translationProvider: result.providerName,
        translationStatus: result.translationStatus,
        originalLanguage: result.sourceLanguage,
      });

      return {
        translatedContent: result.translatedContent,
        translationProvider: result.providerName,
        translationStatus: result.translationStatus,
        sourceLanguage: result.sourceLanguage,
        targetLanguage: result.targetLanguage,
      };
    } catch (error) {
      this.logger.error(
        `Synchronous translation failed for message ${messageId}`,
        error,
      );
      // 返回错误占位符
      return {
        translatedContent: '',
        translationProvider: 'error',
        translationStatus: 'failed',
        sourceLanguage: 'unknown',
        targetLanguage: 'unknown',
      };
    }
  }

  async queueSendJob(
    outbound: UnifiedOutboundMessage,
    messageId: string,
  ): Promise<{
    ok: boolean;
    queued?: boolean;
    externalMessageId?: string;
    error?: unknown;
    errorMessage?: string;
  }> {
    await this.markMessageStatus(messageId, MessageStatus.QUEUED_TO_SEND);
    await this.markMessageStatus(messageId, MessageStatus.SENDING);

    const queueEnabled = this.configService.get<boolean>('FEATURE_SEND_QUEUE');

    // 异步队列模式：将任务发送到队列，worker 负责处理并更新状态
    if (queueEnabled) {
      try {
        // 发送异步任务到消息发送队列
        await this.queueService.addJob(QUEUE_NAMES.MESSAGE_SEND, 'process_job', {
          jobType: MESSAGE_SEND_JOB_TYPES.SEND_OUTBOUND,
          data: {
            messageId,
            sendIdempotencyKey: `${messageId}:${outbound.channelType}:${outbound.channelAccountId}`,
            outboundMessage: outbound,
            requestedAt: new Date().toISOString(),
          },
        });

        this.logger.log(
          `Message send job queued (async) for message ${messageId}`,
        );

        // 返回成功标识（实际发送由 worker 执行）
        return { ok: true, queued: true };
      } catch (error) {
        this.logger.error(
          `Failed to queue message send job for message ${messageId}`,
          error,
        );
        // fallback 至同步模式
        return this.executeSendSync(outbound, messageId);
      }
    }

    // 同步模式：直接发送并更新状态
    return this.executeSendSync(outbound, messageId);
  }

  /**
   * 同步执行消息发送（fallback 模式或 feature flag 禁用时使用）
   */
  private async executeSendSync(
    outbound: UnifiedOutboundMessage,
    messageId: string,
  ): Promise<{
    ok: boolean;
    queued?: boolean;
    externalMessageId?: string;
    error?: unknown;
    errorMessage?: string;
  }> {
    try {
      const adapter = this.channelAdapterManager.getAdapter(outbound.channelType);
      if (!adapter) {
        await this.markMessageStatus(messageId, MessageStatus.FAILED, {
          sendError: `adapter_not_found:${outbound.channelType}`,
        });
        return {
          ok: false,
          error: `adapter_not_found:${outbound.channelType}`,
          errorMessage: `adapter_not_found:${outbound.channelType}`,
        };
      }

      const sendResult = await adapter.sendMessage({
        messageId,
        storeId: outbound.channelAccountId,
        conversationId: outbound.conversationId,
        text: outbound.translatedContent,
        customerId: outbound.customerId,
        externalMessageId: outbound.replyToMessageId,
        targetLanguage: outbound.targetLanguage,
        originalContent: outbound.originalContent,
        translatedContent: outbound.translatedContent,
        translationProvider: outbound.translationProvider,
        metadata: outbound.metadata,
      });

      if (!sendResult.ok) {
        await this.markMessageStatus(messageId, MessageStatus.FAILED, {
          sendError: sendResult.error ? String(sendResult.error) : 'send_failed',
        });
        return {
          ok: false,
          error: sendResult.error || 'send_failed',
          errorMessage:
            sendResult.errorMessage || String(sendResult.error || 'send_failed'),
        };
      }

      await this.markMessageStatus(messageId, MessageStatus.SENT, {
        externalMessageId: sendResult.externalMessageId || undefined,
      });

      return {
        ok: true,
        externalMessageId: sendResult.externalMessageId,
      };
    } catch (error) {
      this.logger.error(`Synchronous message send failed for message ${messageId}`, error);
      await this.markMessageStatus(messageId, MessageStatus.FAILED, {
        sendError: String(error),
      });
      return { ok: false, error: String(error), errorMessage: String(error) };
    }
  }

  private assertInboundInput(input: UnifiedInboundMessage): void {
    if (!String(input.channelType || '').trim()) {
      throw new BadRequestException('channelType is required');
    }
    if (!String(input.channelAccountId || '').trim()) {
      throw new BadRequestException('channelAccountId is required');
    }
    if (!String(input.content || '').trim()) {
      throw new BadRequestException('content is required');
    }
  }

  private generateMessageId(prefix: 'in' | 'out'): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
  }
}
