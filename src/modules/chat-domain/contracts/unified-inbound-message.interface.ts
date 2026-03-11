export type UnifiedAttachment = {
  type?: string;
  url?: string;
  name?: string;
  size?: number;
  metadata?: Record<string, unknown>;
};

export interface UnifiedInboundMessage {
  channelType: string;
  channelAccountId: string;
  externalConversationId: string;
  externalMessageId: string;
  externalCustomerId: string;
  senderId: string;
  senderName: string;
  senderType: 'customer' | 'system' | 'unknown';
  contentType: 'text' | 'image' | 'file' | 'event' | string;
  content: string;
  timestamp: Date;
  rawPayload: Record<string, unknown>;
  detectedLanguage?: string;
  attachments?: UnifiedAttachment[];
  metadata?: Record<string, unknown>;
}
