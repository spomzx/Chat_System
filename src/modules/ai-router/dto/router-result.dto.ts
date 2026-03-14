import { IntentType } from '../enums/intent-type.enum';
import { RouteTarget } from '../enums/route-target.enum';

export class RouterResultDto {
  detectedIntent!: IntentType;
  confidenceScore!: number;
  routeTarget!: RouteTarget;
  toolName?: 'knowledge_search' | 'order_lookup';
  toolInput?: Record<string, unknown>;
  toolResult?: unknown;
  fallbackToHuman!: boolean;
  reason!: string;
  originalMessage!: string;
  translatedMessageZh!: string;
}
