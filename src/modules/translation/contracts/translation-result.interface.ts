export interface TranslationResult {
  translatedText: string;
  detectedSourceLanguage?: string;
  providerName: string;
  confidenceScore?: number;
  rawResult?: unknown;
}
