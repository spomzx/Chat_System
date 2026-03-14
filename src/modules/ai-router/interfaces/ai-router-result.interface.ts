import { IntentType } from '../enums/intent-type.enum';
import { RouteTarget } from '../enums/route-target.enum';

export type RouterToolName = 'knowledge_search' | 'order_lookup';

export interface AiRouterResult {
  detectedIntent: IntentType;
  confidenceScore: number;
  routeTarget: RouteTarget;
  toolName?: RouterToolName;
  toolInput?: Record<string, unknown>;
  toolResult?: unknown;
  fallbackToHuman: boolean;
  reason: string;
  originalMessage: string;
  translatedMessageZh: string;
}
