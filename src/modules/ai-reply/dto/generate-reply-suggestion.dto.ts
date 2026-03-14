import { IntentType } from '../../ai-router/enums/intent-type.enum';
import { RouteTarget } from '../../ai-router/enums/route-target.enum';

export class GenerateReplySuggestionDto {
  messageId!: string;
  conversationId!: string;
  detectedIntent!: IntentType;
  routeTarget!: RouteTarget;
  translatedMessageZh!: string;
  toolResult?: unknown;
}
