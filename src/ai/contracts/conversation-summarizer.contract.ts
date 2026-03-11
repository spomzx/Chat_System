export interface IConversationSummarizer {
  summarize(input: {
    conversationId: string;
    messages: Array<{ role: string; text: string; timestamp?: string }>;
  }): Promise<string>;
}
