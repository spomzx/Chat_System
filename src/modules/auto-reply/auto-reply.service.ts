import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MessageService } from '../message/message.service';
import { WebSocketGatewayService } from '../websocket/websocket.gateway';
import { AiRouterResult } from '../ai-router/interfaces/ai-router-result.interface';
import { AiReplySuggestion } from '../ai-reply/interfaces/ai-reply-suggestion.interface';
import { Message } from '../message/message.entity';
import { AutoReplyLog } from './auto-reply-log.entity';
import { AutoReplyPolicyService } from './auto-reply-policy.service';
import { AutoReplyAttemptResult } from './auto-reply-result.interface';

@Injectable()
export class AutoReplyService {
  private readonly logger = new Logger(AutoReplyService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly messageService: MessageService,
    private readonly websocketGatewayService: WebSocketGatewayService,
    private readonly policyService: AutoReplyPolicyService,
    @InjectRepository(AutoReplyLog)
    private readonly autoReplyLogRepository: Repository<AutoReplyLog>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
  ) {}

  /**
   * 尝试自动回复。
   * 若策略允许，发送回复并写入 auto_reply_log；否则仅记录拦截日志。
   */
  async tryAutoReply(
    message: Message,
    routerResult: AiRouterResult,
    suggestion: AiReplySuggestion | null,
  ): Promise<AutoReplyAttemptResult> {
    const enabled =
      this.configService.get<boolean>('FEATURE_AUTO_REPLY') ?? false;
    if (!enabled) {
      return {
        sent: false,
        policyDecision: 'BLOCK',
        policyReason: 'FEATURE_AUTO_REPLY disabled',
      };
    }

    if (!suggestion) {
      return {
        sent: false,
        policyDecision: 'BLOCK',
        policyReason: 'No suggestion available',
      };
    }

    const policyResult = await this.policyService.evaluateAutoReply(
      routerResult,
      message.conversationId,
      message.channel,
    );

    const logBase = {
      conversationId: message.conversationId,
      messageId: message.id,
      intent: routerResult.detectedIntent,
      toolName: routerResult.toolName,
      confidenceScore: routerResult.confidenceScore,
      policyDecision: policyResult.decision,
    };

    if (policyResult.decision !== 'ALLOW') {
      this.logger.log(
        `AutoReply blocked for message ${message.id}: ${policyResult.reason}`,
      );
      await this.autoReplyLogRepository.save(
        this.autoReplyLogRepository.create({ ...logBase, sent: false }),
      );
      return {
        sent: false,
        policyDecision: policyResult.decision,
        policyReason: policyResult.reason,
      };
    }

    // 选择回复文本：优先用目标语言，回退中文
    const replyText =
      suggestion.suggestionTextUserLang?.trim() ||
      suggestion.suggestionTextZh?.trim() ||
      '';
    const replyLanguage =
      suggestion.targetLanguage || 'zh-CN';

    if (!replyText) {
      this.logger.warn(
        `AutoReply ALLOW but empty replyText for message ${message.id}`,
      );
      await this.autoReplyLogRepository.save(
        this.autoReplyLogRepository.create({
          ...logBase,
          policyDecision: 'BLOCK',
          sent: false,
        }),
      );
      return {
        sent: false,
        policyDecision: 'BLOCK',
        policyReason: 'Empty reply text',
      };
    }

    // 发送回复
    let sent = false;
    let sentMessageId: string | undefined;
    let sentExternalMessageId: string | undefined;
    let senderError: string | undefined;
    try {
      const sendResult = await this.messageService.sendOutbound({
        conversationId: message.conversationId,
        text: replyText,
        storeId: '',
      });
      if (sendResult?.ok) {
        sent = true;
        sentMessageId = sendResult.messageId as string | undefined;
        sentExternalMessageId = sendResult.externalMessageId as string | undefined;
        this.logger.log(
          `AutoReply sent for message ${message.id}, conv=${message.conversationId}, sentMsgId=${sentMessageId}, externalId=${sentExternalMessageId}`,
        );
      } else {
        senderError = String(sendResult?.error || sendResult?.reason || 'unknown');
        this.logger.warn(
          `AutoReply send failed for message ${message.id}: ${senderError}`,
        );
      }
    } catch (error) {
      senderError = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `AutoReply send failed for message ${message.id}: ${senderError}`,
      );
    }

    // 标记已发送的出站消息（rawPayload.autoReply）
    if (sent && sentMessageId) {
      try {
        const sentMsg = await this.messageRepository.findOne({
          where: { id: sentMessageId },
        });
        if (sentMsg) {
          sentMsg.rawPayload = {
            ...(sentMsg.rawPayload || {}),
            autoReply: {
              sent: true,
              triggeredByMessageId: message.id,
              intent: routerResult.detectedIntent,
              confidenceScore: routerResult.confidenceScore,
            },
          };
          await this.messageRepository.save(sentMsg);
        }
      } catch (_annotateErr) {
        this.logger.warn(
          `AutoReply: failed to annotate outbound message ${sentMessageId}`,
        );
      }
    }

    const savedLog = await this.autoReplyLogRepository.save(
      this.autoReplyLogRepository.create({
        ...logBase,
        replyText,
        replyLanguage,
        sent,
        externalMessageId: sentExternalMessageId,
        provider: sent
          ? (this.configService.get<string>('OUTBOUND_SENDER_MODE') === 'mock'
              ? 'mock'
              : 'tiktok')
          : undefined,
        sentAt: sent ? new Date() : undefined,
        errorMessage: senderError,
      }),
    );

    if (sent) {
      if (sentMessageId) {
        try {
          const sentMsg = await this.messageRepository.findOne({
            where: { id: sentMessageId },
          });
          if (sentMsg) {
            sentMsg.rawPayload = {
              ...(sentMsg.rawPayload || {}),
              autoReply: {
                sent: true,
                sourceId: String(savedLog.id),
                triggeredByMessageId: message.id,
                intent: routerResult.detectedIntent,
                confidenceScore: routerResult.confidenceScore,
                replyText,
              },
            };
            await this.messageRepository.save(sentMsg);
          }
        } catch (_autoReplyAnnotateError) {
          this.logger.warn(`AutoReply: failed to attach feedback source for ${sentMessageId}`);
        }
      }

      const wsPayload = {
        sourceId: String(savedLog.id),
        messageId: message.id,
        conversationId: message.conversationId,
        replyText,
        replyLanguage,
        intent: routerResult.detectedIntent,
        confidenceScore: routerResult.confidenceScore,
      };
      this.websocketGatewayService.sendToConversation(
        message.conversationId,
        'auto_reply_sent',
        wsPayload,
      );
      this.websocketGatewayService.broadcastToAgents('auto_reply_sent', wsPayload);
    }

    return {
      sent,
      policyDecision: policyResult.decision,
      policyReason: policyResult.reason,
      replyText,
    };
  }
}
