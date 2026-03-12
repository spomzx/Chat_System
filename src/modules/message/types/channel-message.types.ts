export type ChannelSendParams = {
  messageId?: string;
  storeId: string;
  conversationId: string;
  text: string;
  customerId?: string;
  externalMessageId?: string;
  targetLanguage?: string;
  originalContent?: string;
  translatedContent?: string;
  translationProvider?: string;
  metadata?: Record<string, unknown>;
};

export type ChannelSendResult = {
  ok: boolean;
  externalMessageId?: string;
  providerResponse?: unknown;
  error?: unknown;
  errorMessage?: string;
  rawResponse?: unknown;
};
