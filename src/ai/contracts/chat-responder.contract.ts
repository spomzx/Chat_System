export interface IChatResponder {
  respond(input: {
    conversationId: string;
    channel: string;
    text: string;
    language?: string;
  }): Promise<{
    reply: string;
    confidence?: number;
  }>;
}
