import { Injectable } from '@nestjs/common';
import { IntentType } from '../enums/intent-type.enum';
import { RouteTarget } from '../enums/route-target.enum';
import { RouterToolName } from '../interfaces/ai-router-result.interface';

export interface RuleRouteDecision {
  routeTarget: RouteTarget;
  toolName?: RouterToolName;
  fallbackToHuman: boolean;
  reason: string;
}

@Injectable()
export class RuleRouterService {
  resolve(intent: IntentType): RuleRouteDecision {
    switch (intent) {
      case IntentType.PRODUCT_KNOWLEDGE:
        return {
          routeTarget: RouteTarget.KNOWLEDGE,
          toolName: 'knowledge_search',
          fallbackToHuman: false,
          reason: 'Matched product intent',
        };
      case IntentType.ORDER_QUERY:
        return {
          routeTarget: RouteTarget.ORDER,
          toolName: 'order_lookup',
          fallbackToHuman: false,
          reason: 'Matched order intent',
        };
      default:
        return {
          routeTarget: RouteTarget.HUMAN,
          fallbackToHuman: true,
          reason: 'Routed to human fallback',
        };
    }
  }
}
