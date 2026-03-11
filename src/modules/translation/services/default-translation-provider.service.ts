import { Injectable } from '@nestjs/common';
import {
  ITranslationProvider,
  TranslationRequest,
  TranslationResult,
} from '../contracts';
import { TranslationService } from '../translation.service';

@Injectable()
export class DefaultTranslationProviderService implements ITranslationProvider {
  readonly name = 'default';

  constructor(private readonly translationService: TranslationService) {}

  async detectLanguage(text: string): Promise<string> {
    return this.translationService.detectLanguage(text);
  }

  async translate(params: TranslationRequest): Promise<TranslationResult> {
    const translatedText = await this.translationService.translate(
      params.sourceText,
      params.targetLanguage,
      params.sourceLanguage || 'auto',
      this.name,
    );

    return {
      translatedText,
      providerName: this.name,
    };
  }
}
