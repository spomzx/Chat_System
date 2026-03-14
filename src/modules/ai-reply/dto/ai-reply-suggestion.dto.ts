import { IntentType } from '../../ai-router/enums/intent-type.enum';
import { RouteTarget } from '../../ai-router/enums/route-target.enum';
import { SuggestionType } from '../enums/suggestion-type.enum';

export class AiReplySuggestionDto {
  sourceId?: string;
  messageId!: string;
  conversationId!: string;
  detectedIntent!: IntentType;
  routeTarget!: RouteTarget;
  suggestionType!: SuggestionType;
  suggestionTextZh!: string;
  suggestionTextUserLang?: string;
  targetLanguage?: string;
  suggestionConfidence!: number;
  generatedBy!: 'template' | 'rule' | 'llm';
  reason!: string;
  createdAt!: string;
}
