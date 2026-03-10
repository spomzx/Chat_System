export interface TikTokWebhookPayload {
  conversation_id?: string;
  conversationId?: string;
  message_id?: string;
  messageId?: string;
  store_id?: string;
  storeId?: string;
  customer_id?: string;
  customerId?: string;
  customer_name?: string;
  customerName?: string;
  customer_display_name?: string;
  customerDisplayName?: string;
  language?: string;
  text?: string;
  content?: {
    text?: string;
    language?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface NormalizedTikTokWebhook {
  conversationId: string;
  externalMessageId: string;
  storeId: string;
  customerId?: string;
  customerDisplayName?: string;
  language?: string;
  text: string;
  rawPayload: TikTokWebhookPayload;
}
