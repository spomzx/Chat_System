export interface IIntentClassifier {
  classify(input: { text: string; language?: string }): Promise<{
    intent: string;
    confidence: number;
    slots?: Record<string, unknown>;
  }>;
}
