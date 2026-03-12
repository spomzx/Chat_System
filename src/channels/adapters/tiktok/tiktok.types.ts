export interface TikTokNormalizedContent {
  contentType: 'text' | 'image' | 'file' | 'event' | string;
  text: string;
  attachments?: Array<{
    type?: string;
    url?: string;
    name?: string;
    size?: number;
    metadata?: Record<string, unknown>;
  }>;
}

export interface TikTokWebhookNormalized {
  channelType: 'tiktok';
  channelAccountId: string;
  externalConversationId: string;
  externalMessageId: string;
  externalCustomerId: string;
  senderId: string;
  senderName: string;
  senderType: 'customer' | 'system' | 'unknown';
  timestamp: Date;
  content: TikTokNormalizedContent;
  detectedLanguage?: string;
  rawPayload: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface TikTokSendConfig {
  accessToken: string;
  appKey?: string;
  appSecret?: string;
  apiBaseUrl: string;
  sendPath: string;
}

export interface TikTokSendRequest {
  channelType: string;
  channelAccountId: string;
  conversationId: string;
  messageId?: string;
  customerId?: string;
  targetLanguage?: string;
  originalContent?: string;
  translatedContent?: string;
  translationProvider?: string;
  text: string;
  replyToMessageId?: string;
  metadata?: Record<string, unknown>;
}

export interface TikTokSendResult {
  ok: boolean;
  externalMessageId?: string;
  providerResponse?: unknown;
  error?: unknown;
  errorMessage?: string;
  rawResponse?: unknown;
}
