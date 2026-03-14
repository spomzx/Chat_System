import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Conversation } from '../conversation/conversation.entity';
import { Message } from '../message/message.entity';
import { TranslationService } from '../translation/translation.service';
import { WebSocketGatewayService } from '../websocket/websocket.gateway';
import { RouteTarget } from '../ai-router/enums/route-target.enum';
import { AiRouterResult } from '../ai-router/interfaces/ai-router-result.interface';
import { ConversationContext } from '../conversation-context/interfaces/conversation-context.interface';
import { AiReplySuggestionEntity } from './entities/ai-reply-suggestion.entity';
import { AiReplySuggestion } from './interfaces/ai-reply-suggestion.interface';
import { ProductReplyTemplateService } from './templates/product-reply-template.service';
import { OrderReplyTemplateService } from './templates/order-reply-template.service';
import { HumanHandoffTemplateService } from './templates/human-handoff-template.service';
import { SuggestionType } from './enums/suggestion-type.enum';

@Injectable()
export class AiReplySuggestionService {
  private readonly logger = new Logger(AiReplySuggestionService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly translationService: TranslationService,
    private readonly websocketGatewayService: WebSocketGatewayService,
    private readonly productReplyTemplateService: ProductReplyTemplateService,
    private readonly orderReplyTemplateService: OrderReplyTemplateService,
    private readonly humanHandoffTemplateService: HumanHandoffTemplateService,
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(AiReplySuggestionEntity)
    private readonly aiReplySuggestionRepository: Repository<AiReplySuggestionEntity>,
  ) {}

  async generateForRouteResult(
    messageId: string,
    routeResult: AiRouterResult,
    context?: ConversationContext,
  ): Promise<AiReplySuggestion | null> {
    const enabled = this.configService.get<boolean>('FEATURE_AI_REPLY_SUGGESTION') ?? false;
    if (!enabled) {
      return null;
    }

    const message = await this.messageRepository.findOne({ where: { id: messageId } });
    if (!message) {
      this.logger.warn(`AI Reply skipped: message not found (${messageId})`);
      return null;
    }

    if ((message.rawPayload || {}).aiReplySuggestion) {
      return null;
    }

    this.logger.log(`AI Reply suggestion triggered for message ${messageId}`);

    try {
      const conversation = await this.conversationRepository.findOne({
        where: { id: message.conversationId },
      });

      const templateResult = this.buildTemplate(routeResult);
      this.logger.log(
        `AI Reply suggestion type determined: ${templateResult.suggestionType}`,
      );

      const preview = await this.generateUserLanguagePreview(
        templateResult.suggestionTextZh,
        conversation,
      );

      const suggestion: AiReplySuggestion = {
        messageId: message.id,
        conversationId: message.conversationId,
        detectedIntent: routeResult.detectedIntent,
        routeTarget: routeResult.routeTarget,
        suggestionType: templateResult.suggestionType,
        suggestionTextZh: templateResult.suggestionTextZh,
        suggestionTextUserLang: preview.suggestionTextUserLang,
        targetLanguage: preview.targetLanguage,
        suggestionConfidence: templateResult.suggestionConfidence,
        generatedBy: 'template',
        reason: preview.reason
          ? `${templateResult.reason}; ${preview.reason}`
          : templateResult.reason,
        createdAt: new Date().toISOString(),
      };

      const persisted = await this.persistSuggestion(message, suggestion);
      await this.pushSuggestion(message, persisted);
      return persisted;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `AI Reply suggestion failed for message ${messageId}: ${errorMessage}`,
        error instanceof Error ? error.stack : undefined,
      );
      return null;
    }
  }

  private buildTemplate(routeResult: AiRouterResult): {
    suggestionType: SuggestionType;
    suggestionTextZh: string;
    suggestionConfidence: number;
    reason: string;
  } {
    const toolResult = routeResult.toolResult as
      | {
          matched?: boolean;
          reason?: string;
          data?: Record<string, unknown>;
        }
      | undefined;

    if (routeResult.routeTarget === RouteTarget.KNOWLEDGE) {
      const items = Array.isArray(toolResult?.data?.items)
        ? (toolResult?.data?.items as Array<Record<string, unknown>>)
        : [];
      const firstItem = items[0] || {};
      return this.productReplyTemplateService.build({
        userQuestionZh: routeResult.translatedMessageZh,
        matched: Boolean(toolResult?.matched),
        productName: String(firstItem.productName || '').trim() || undefined,
        knowledgeType: String(firstItem.knowledgeType || '').trim() || undefined,
        title: String(firstItem.title || '').trim() || undefined,
        content: String(firstItem.content || '').trim() || undefined,
      });
    }

    if (routeResult.routeTarget === RouteTarget.ORDER) {
      const data = (toolResult?.data || {}) as Record<string, unknown>;
      return this.orderReplyTemplateService.build({
        matched: Boolean(toolResult?.matched),
        reason: toolResult?.reason,
        orderNumber: String(data.orderNumber || '').trim() || undefined,
        status: String(data.status || '').trim() || undefined,
        shipment: String(data.shipment || '').trim() || undefined,
        trackingNumber: String(data.trackingNumber || '').trim() || undefined,
        carrier: String(data.carrier || '').trim() || undefined,
      });
    }

    return this.humanHandoffTemplateService.build();
  }

  private async generateUserLanguagePreview(
    suggestionTextZh: string,
    conversation: Conversation | null,
  ): Promise<{
    suggestionTextUserLang?: string;
    targetLanguage?: string;
    reason?: string;
  }> {
    const targetLanguage = String(
      conversation?.primaryLanguage || conversation?.lastDetectedLanguage || '',
    ).trim();

    if (!targetLanguage) {
      return {
        reason: 'Target language missing, only zh suggestion generated',
      };
    }

    if (targetLanguage === 'zh-CN' || targetLanguage === 'zh') {
      this.logger.log('AI Reply preview translation skipped because target language is zh-CN');
      return {
        suggestionTextUserLang: suggestionTextZh,
        targetLanguage: 'zh-CN',
      };
    }

    try {
      this.logger.log(
        `Generating AI Reply preview translation to ${targetLanguage}`,
      );

      const translated = await this.translationService.translate(
        suggestionTextZh,
        targetLanguage,
        'zh-CN',
        String(conversation?.translationProvider || 'default').trim(),
      );

      this.logger.log(
        `AI Reply preview translation generated for target language ${targetLanguage}`,
      );

      return {
        suggestionTextUserLang: translated || suggestionTextZh,
        targetLanguage,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `AI Reply preview translation failed for ${targetLanguage}: ${errorMessage}`,
      );
      return {
        targetLanguage,
        reason: 'Preview translation failed, only zh suggestion generated',
      };
    }
  }

  private async persistSuggestion(
    message: Message,
    suggestion: AiReplySuggestion,
  ): Promise<AiReplySuggestion> {
    const saved = await this.aiReplySuggestionRepository.save(
      this.aiReplySuggestionRepository.create({
        messageId: suggestion.messageId,
        conversationId: suggestion.conversationId,
        detectedIntent: suggestion.detectedIntent,
        routeTarget: suggestion.routeTarget,
        suggestionType: suggestion.suggestionType,
        suggestionTextZh: suggestion.suggestionTextZh,
        suggestionTextUserLang: suggestion.suggestionTextUserLang,
        targetLanguage: suggestion.targetLanguage,
        suggestionConfidence: suggestion.suggestionConfidence,
        generatedBy: suggestion.generatedBy,
        reason: suggestion.reason,
      }),
    );

    const payload: AiReplySuggestion = {
      ...suggestion,
      sourceId: String(saved.id),
    };

    message.rawPayload = {
      ...(message.rawPayload || {}),
      aiReplySuggestion: payload,
    };
    await this.messageRepository.save(message);

    this.logger.log(`AI Reply suggestion persisted for message ${message.id}`);
    return payload;
  }

  private async pushSuggestion(
    message: Message,
    suggestion: AiReplySuggestion,
  ): Promise<void> {
    const payload = {
      sourceId: suggestion.sourceId || null,
      messageId: suggestion.messageId,
      conversationId: suggestion.conversationId,
      suggestionType: suggestion.suggestionType,
      suggestionTextZh: suggestion.suggestionTextZh,
      suggestionTextUserLang: suggestion.suggestionTextUserLang || null,
      targetLanguage: suggestion.targetLanguage || null,
      suggestionConfidence: suggestion.suggestionConfidence,
      generatedBy: suggestion.generatedBy,
      reason: suggestion.reason,
    };

    this.websocketGatewayService.sendToConversation(
      message.conversationId,
      'ai_reply_suggestion_ready',
      payload,
    );
    this.websocketGatewayService.broadcastToAgents(
      'ai_reply_suggestion_ready',
      payload,
    );

    this.logger.log(`AI Reply websocket pushed for message ${message.id}`);
  }
}
