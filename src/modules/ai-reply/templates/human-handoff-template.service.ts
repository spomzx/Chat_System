import { Injectable } from '@nestjs/common';
import { SuggestionType } from '../enums/suggestion-type.enum';

@Injectable()
export class HumanHandoffTemplateService {
  build(): {
    suggestionType: SuggestionType;
    suggestionTextZh: string;
    suggestionConfidence: number;
    reason: string;
  } {
    return {
      suggestionType: SuggestionType.HUMAN_HANDOFF_REPLY,
      suggestionTextZh: '很抱歉给您带来不好的体验，我这边先为您记录情况，并转由人工客服继续为您跟进处理。',
      suggestionConfidence: 0.93,
      reason: 'Generated human handoff reply by template',
    };
  }
}
