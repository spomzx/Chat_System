export interface TikTokWebhookPayload {
  event?: string;
  event_type?: string;
  eventTime?: number | string;
  event_time?: number | string;
  conversation_id?: string;
  conversationId?: string;
  message_id?: string;
  messageId?: string;
  sender_id?: string;
  senderId?: string;
  sender_type?: string;
  senderType?: string;
  store_id?: string;
  storeId?: string;
  shop_id?: string;
  shopId?: string;
  shop_name?: string;
  shopName?: string;
  store_name?: string;
  storeName?: string;
  customer_id?: string;
  customerId?: string;
  customer_name?: string;
  customerName?: string;
  customer_display_name?: string;
  customerDisplayName?: string;
  language?: string;
  text?: string;
  content?: {
    id?: string;
    content_type?: string;
    contentType?: string;
    text?: string;
    language?: string;
    attachments?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  message?: {
    id?: string;
    content_type?: string;
    contentType?: string;
    text?: string;
    language?: string;
    timestamp?: number | string;
    attachments?: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  attachments?: Array<Record<string, unknown>>;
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
