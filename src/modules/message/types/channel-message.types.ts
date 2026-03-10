export type ChannelSendParams = {
  storeId: string;
  conversationId: string;
  text: string;
  customerId?: string;
  externalMessageId?: string;
  metadata?: Record<string, unknown>;
};

export type ChannelSendResult = {
  ok: boolean;
  externalMessageId?: string;
  error?: unknown;
  rawResponse?: unknown;
};
