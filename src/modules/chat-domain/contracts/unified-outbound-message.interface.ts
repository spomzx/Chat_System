export interface UnifiedOutboundMessage {
  channelType: string;
  channelAccountId: string;
  conversationId: string;
  customerId: string;
  targetLanguage: string;
  contentType: 'text' | 'image' | 'file' | string;
  originalContent: string;
  translatedContent: string;
  translationProvider: string;
  replyToMessageId?: string;
  metadata?: Record<string, unknown>;
}
