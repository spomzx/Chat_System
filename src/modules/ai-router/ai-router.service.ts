import { Injectable, Logger } from '@nestjs/common';
import { RouteMessageDto } from './dto/route-message.dto';
import { IntentType } from './enums/intent-type.enum';
import { AiRouterResult } from './interfaces/ai-router-result.interface';
import { IntentClassifierService } from './strategies/intent-classifier.service';
import { RuleRouterService } from './strategies/rule-router.service';
import { KnowledgeSearchTool } from './tools/knowledge-search.tool';
import { OrderLookupTool } from './tools/order-lookup.tool';
import { ConversationContext } from '../conversation-context/interfaces/conversation-context.interface';

@Injectable()
export class AiRouterService {
  private readonly logger = new Logger(AiRouterService.name);

  constructor(
    private readonly intentClassifier: IntentClassifierService,
    private readonly ruleRouter: RuleRouterService,
    private readonly knowledgeSearchTool: KnowledgeSearchTool,
    private readonly orderLookupTool: OrderLookupTool,
  ) {}

  async routeMessage(input: RouteMessageDto, context?: ConversationContext): Promise<AiRouterResult> {
    const originalMessage = String(input.messageText || '').trim();
    const translatedMessageZh = String(input.translatedMessageZh || originalMessage).trim();

    this.logger.log(
      `Routing message ${String(input.messageId || '').trim() || '(no-message-id)'} in conversation ${
        String(input.conversationId || '').trim() || '(no-conversation-id)'
      } (contextSize=${context?.totalLoaded ?? 0})`,
    );

    const classification = this.intentClassifier.classify(
      translatedMessageZh,
      originalMessage,
      context,
    );

    this.logger.log(
      `Intent classified: intent=${classification.intent}, confidence=${classification.confidenceScore}`,
    );

    const routeDecision = this.ruleRouter.resolve(classification.intent);

    const baseResult: AiRouterResult = {
      detectedIntent: classification.intent,
      confidenceScore: classification.confidenceScore,
      routeTarget: routeDecision.routeTarget,
      toolName: routeDecision.toolName,
      toolInput: { query: translatedMessageZh },
      fallbackToHuman: routeDecision.fallbackToHuman,
      reason: `${classification.reason}; ${routeDecision.reason}`,
      originalMessage,
      translatedMessageZh,
    };

    if (routeDecision.toolName === 'knowledge_search') {
      this.logger.log('Invoking tool: knowledge_search');
      const toolResult = await this.knowledgeSearchTool.execute({
        query: translatedMessageZh,
        languageCode: input.languageCode,
        context,
      });

      return this.withLogging({
        ...baseResult,
        toolResult,
        reason: `${baseResult.reason}; ${toolResult.reason}`,
      });
    }

    if (routeDecision.toolName === 'order_lookup') {
      this.logger.log('Invoking tool: order_lookup');
      const toolResult = await this.orderLookupTool.execute({
        query: translatedMessageZh,
        context,
      });

      return this.withLogging({
        ...baseResult,
        toolResult,
        reason: `${baseResult.reason}; ${toolResult.reason}`,
      });
    }

    return this.withLogging({
      ...baseResult,
      detectedIntent: IntentType.HUMAN_AGENT,
      routeTarget: routeDecision.routeTarget,
      fallbackToHuman: true,
      toolName: undefined,
      toolInput: undefined,
      toolResult: {
        matched: false,
        reason: 'Fallback to human agent',
      },
    });
  }

  private withLogging(result: AiRouterResult): AiRouterResult {
    const toolResult = result.toolResult as { matched?: boolean } | undefined;
    this.logger.log(
      JSON.stringify({
        detectedIntent: result.detectedIntent,
        routeTarget: result.routeTarget,
        toolName: result.toolName ?? null,
        matched: toolResult?.matched ?? null,
        fallbackToHuman: result.fallbackToHuman,
      }),
    );
    return result;
  }
}
