export interface UnifiedInboundMessage {
  channelType: string;
  channelAccountId: string;
  externalConversationId: string;
  externalMessageId: string;
  senderId: string;
  senderName?: string;
  contentType: 'text' | 'image' | 'file' | 'audio' | 'video' | 'system';
  content: string;
  timestamp: string;
  rawPayload: Record<string, unknown>;
}
