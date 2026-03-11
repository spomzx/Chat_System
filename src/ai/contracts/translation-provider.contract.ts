export interface ITranslationProvider {
  translate(input: {
    text: string;
    sourceLang?: string;
    targetLang: string;
  }): Promise<string>;
}
