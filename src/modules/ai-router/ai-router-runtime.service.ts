import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiReplySuggestionService } from '../ai-reply/ai-reply-suggestion.service';
import { AutoReplyService } from '../auto-reply/auto-reply.service';
import { Message } from '../message/message.entity';
import { WebSocketGatewayService } from '../websocket/websocket.gateway';
import { ConversationContextService } from '../conversation-context/conversation-context.service';
import { ConversationContext } from '../conversation-context/interfaces/conversation-context.interface';
import { AiRouterService } from './ai-router.service';
import { AiRouterLog } from './entities/ai-router-log.entity';
import { AiRouterResult } from './interfaces/ai-router-result.interface';
import { SafetyService } from '../safety/safety.service';
import { SafetyDecision } from '../safety/enums/safety-decision.enum';
import { SuggestionType } from '../ai-reply/enums/suggestion-type.enum';

@Injectable()
export class AiRouterRuntimeService {
  private readonly logger = new Logger(AiRouterRuntimeService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly aiRouterService: AiRouterService,
    private readonly aiReplySuggestionService: AiReplySuggestionService,
    private readonly autoReplyService: AutoReplyService,
    private readonly websocketGatewayService: WebSocketGatewayService,
    private readonly conversationContextService: ConversationContextService,
    private readonly safetyService: SafetyService,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(AiRouterLog)
    private readonly aiRouterLogRepository: Repository<AiRouterLog>,
  ) {}

  async processInboundMessage(messageId: string): Promise<void> {
    const enabled = this.configService.get<boolean>('FEATURE_AI_ROUTER') ?? false;
    if (!enabled) {
      return;
    }

    const message = await this.messageRepository.findOne({ where: { id: messageId } });
    if (!message) {
      this.logger.warn(`AI Router skipped: message not found (${messageId})`);
      return;
    }

    const direction = String(message.direction || message.type || '').toUpperCase();
    if (direction !== 'IN') {
      return;
    }

    const translationStatus = String(message.translationStatus || '').toLowerCase();
    if (['queued', 'pending', 'translating'].includes(translationStatus)) {
      this.logger.log(
        `AI Router deferred: translation not ready for message ${message.id} (status=${translationStatus})`,
      );
      return;
    }

    const existingRaw = (message.rawPayload || {}) as Record<string, unknown>;
    if (existingRaw.aiRouter && translationStatus === 'translated') {
      return;
    }

    const originalMessage = String(
      message.originalContent || message.text || '',
    ).trim();
    const translatedMessageZh = String(
      message.displayContentZh || originalMessage,
    ).trim();

    if (!translatedMessageZh) {
      this.logger.warn(`AI Router skipped: empty translated text (${message.id})`);
      return;
    }

    this.logger.log(
      `AI Router triggered for message ${message.id}, conversation ${message.conversationId}`,
    );

    try {
      const context = await this.conversationContextService.getContext(
        message.conversationId,
        message.id,
      );
      this.logger.log(
        `AI Router context loaded: contextSize=${context.messages.length} for message ${message.id}`,
      );

      const result = await this.aiRouterService.routeMessage({
        messageText: originalMessage,
        translatedMessageZh,
        messageId: message.id,
        conversationId: message.conversationId,
        customerId: message.customerId,
        languageCode: message.originalLanguage,
      }, context);

      // ── Safety Layer ─────────────────────────────────────────────────────
      const safetyResult = await this.safetyService.evaluate(
        translatedMessageZh,
        result,
        { conversationId: message.conversationId, messageId: message.id },
      );

      // Safety 覆写 routerResult（不可变，构建新对象）
      const finalResult: AiRouterResult = this.applySafetyDecision(result, safetyResult.decision);
      // ────────────────────────────────────────────────────────────────────────

      await this.persistSuccess(message, finalResult, context, safetyResult);
      await this.pushWebsocketEvent(message, finalResult, safetyResult);

      // suggestion: HUMAN_REQUIRED 时强制使用 HUMAN_HANDOFF_REPLY
      const suggestion = await this.aiReplySuggestionService.generateForRouteResult(
        message.id,
        finalResult,
        context,
      );

      // autoReply: HUMAN_REQUIRED / SUGGEST_ONLY / AUTO_REPLY_BLOCKED 时不允许自动发
      if (
        safetyResult.decision === SafetyDecision.HUMAN_REQUIRED ||
        safetyResult.decision === SafetyDecision.SUGGEST_ONLY ||
        safetyResult.decision === SafetyDecision.AUTO_REPLY_BLOCKED
      ) {
        this.logger.log(
          `AutoReply blocked by Safety Layer (decision=${safetyResult.decision}) for message ${message.id}`,
        );
      } else {
        await this.autoReplyService.tryAutoReply(message, finalResult, suggestion);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `AI Router failed for message ${message.id}: ${errorMessage}`,
        error instanceof Error ? error.stack : undefined,
      );

      await this.persistFailure(message, errorMessage);
    }
  }

  private async persistSuccess(
    message: Message,
    result: AiRouterResult,
    context?: ConversationContext,
    safetyResult?: import('../safety/interfaces/safety-result.interface').SafetyResult,
  ): Promise<void> {
    await this.aiRouterLogRepository.save(
      this.aiRouterLogRepository.create({
        messageId: message.id,
        conversationId: message.conversationId,
        detectedIntent: result.detectedIntent,
        confidenceScore: result.confidenceScore,
        routeTarget: result.routeTarget,
        toolName: result.toolName,
        toolInputJson: this.safeJsonStringify(result.toolInput),
        toolResultJson: this.safeJsonStringify(result.toolResult),
        fallbackToHuman: result.fallbackToHuman,
        reason: result.reason,
        contextSize: context?.messages?.length ?? 0,
      }),
    );

    const aiRouterPayload = {
      detectedIntent: result.detectedIntent,
      confidenceScore: result.confidenceScore,
      routeTarget: result.routeTarget,
      toolName: result.toolName,
      fallbackToHuman: result.fallbackToHuman,
      reason: result.reason,
      toolResultSummary: this.buildToolResultSummary(result),
      safety: safetyResult
        ? {
            decision: safetyResult.decision,
            ruleType: safetyResult.ruleType,
            matchedKeywords: safetyResult.matchedKeywords,
            reason: safetyResult.reason,
            riskLevel: safetyResult.riskLevel,
          }
        : null,
      processedAt: new Date().toISOString(),
    };

    message.rawPayload = {
      ...(message.rawPayload || {}),
      aiRouter: aiRouterPayload,
    };
    await this.messageRepository.save(message);

    this.logger.log(
      `AI Router result persisted for message ${message.id} (intent=${result.detectedIntent})`,
    );
  }

  private async persistFailure(message: Message, errorMessage: string): Promise<void> {
    await this.aiRouterLogRepository.save(
      this.aiRouterLogRepository.create({
        messageId: message.id,
        conversationId: message.conversationId,
        fallbackToHuman: true,
        reason: 'AI Router execution failed',
        errorMessage,
      }),
    );

    const rawPayload = {
      ...(message.rawPayload || {}),
      aiRouter: {
        fallbackToHuman: true,
        reason: 'AI Router execution failed',
        errorMessage,
        processedAt: new Date().toISOString(),
      },
    };
    message.rawPayload = rawPayload;
    await this.messageRepository.save(message);

    this.logger.log(`AI Router failure persisted for message ${message.id}`);
  }

  private async pushWebsocketEvent(
    message: Message,
    result: AiRouterResult,
    safetyResult?: import('../safety/interfaces/safety-result.interface').SafetyResult,
  ): Promise<void> {
    const payload = {
      messageId: message.id,
      conversationId: message.conversationId,
      detectedIntent: result.detectedIntent,
      routeTarget: result.routeTarget,
      toolName: result.toolName || null,
      fallbackToHuman: result.fallbackToHuman,
      reason: result.reason,
      toolResultSummary: this.buildToolResultSummary(result),
      safety: safetyResult
        ? {
            decision: safetyResult.decision,
            ruleType: safetyResult.ruleType,
            reason: safetyResult.reason,
          }
        : null,
    };

    this.websocketGatewayService.sendToConversation(
      message.conversationId,
      'ai_router_result_ready',
      payload,
    );
    this.websocketGatewayService.broadcastToAgents(
      'ai_router_result_ready',
      payload,
    );

    this.logger.log(`AI Router websocket pushed for message ${message.id}`);
  }

  private buildToolResultSummary(result: AiRouterResult): string {
    const toolResult = result.toolResult as
      | {
          matched?: boolean;
          reason?: string;
          data?: Record<string, unknown>;
        }
      | undefined;

    if (!toolResult) return '';

    if (result.toolName === 'order_lookup') {
      const data = (toolResult.data || {}) as Record<string, unknown>;
      const orderNumber = String(data.orderNumber || '').trim();
      const carrier = String(data.carrier || '').trim();
      const shipment = String(data.shipment || '').trim();
      const parts = [orderNumber, carrier, shipment].filter(Boolean);
      if (parts.length > 0) return parts.join(' / ');
    }

    if (result.toolName === 'knowledge_search') {
      const data = (toolResult.data || {}) as Record<string, unknown>;
      const total = Number(data.total || 0);
      if (Number.isFinite(total) && total > 0) {
        return `命中知识条目 ${total} 条`;
      }
    }

    return String(toolResult.reason || result.reason || '').trim();
  }

  private safeJsonStringify(input: unknown): string | undefined {
    if (input === undefined || input === null) return undefined;
    try {
      return JSON.stringify(input);
    } catch {
      return undefined;
    }
  }

  /**
   * 根据 SafetyDecision 覆盖 routerResult 字段。
   * Safety 优先级高于 Router。
   */
  private applySafetyDecision(
    routerResult: AiRouterResult,
    decision: SafetyDecision,
  ): AiRouterResult {
    if (decision === SafetyDecision.SAFE) {
      return routerResult;
    }

    if (decision === SafetyDecision.HUMAN_REQUIRED) {
      return {
        ...routerResult,
        fallbackToHuman: true,
        reason: `${routerResult.reason}; Safety: HUMAN_REQUIRED`,
        toolName: undefined,
        toolResult: undefined,
        // 强制 routeTarget 覆盖为 HUMAN_AGENT（保持类型兼容）
        routeTarget: 'HUMAN_AGENT' as AiRouterResult['routeTarget'],
      };
    }

    if (
      decision === SafetyDecision.SUGGEST_ONLY ||
      decision === SafetyDecision.AUTO_REPLY_BLOCKED
    ) {
      return {
        ...routerResult,
        reason: `${routerResult.reason}; Safety: ${decision}`,
      };
    }

    return routerResult;
  }
}
