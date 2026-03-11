import { TranslationResult } from './translation-result.interface';

export interface TranslationRequest {
  sourceText: string;
  sourceLanguage?: string;
  targetLanguage: string;
  purpose?: string;
}

export interface ITranslationProvider {
  readonly name: string;
  detectLanguage(text: string): Promise<string>;
  translate(params: TranslationRequest): Promise<TranslationResult>;
}
