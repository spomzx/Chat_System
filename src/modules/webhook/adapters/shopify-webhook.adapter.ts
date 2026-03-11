import { Injectable } from '@nestjs/common';
import { UnifiedInboundMessage } from '../../chat-domain/contracts';

@Injectable()
export class ShopifyWebhookAdapter {
  toUnifiedInboundMessage(payload: Record<string, unknown>): UnifiedInboundMessage {
    const timestamp = Date.now();

    return {
      channelType: 'SHOPIFY',
      channelAccountId: String(
        payload?.store_id || payload?.shop_id || payload?.storeId || 'unknown_store',
      ).trim(),
      externalConversationId: String(
        payload?.conversation_id || payload?.conversationId || payload?.id || `sp_conv_${timestamp}`,
      ).trim(),
      externalMessageId: String(
        payload?.message_id || payload?.messageId || payload?.id || `sp_msg_${timestamp}`,
      ).trim(),
      externalCustomerId: String(
        payload?.customer_id || payload?.customerId || 'unknown_customer',
      ).trim(),
      senderId: String(payload?.customer_id || payload?.customerId || 'unknown_customer').trim(),
      senderName: String(
        payload?.customer_name || payload?.customerName || 'Shopify Customer',
      ).trim(),
      senderType: 'customer',
      contentType: 'text',
      content: String(payload?.text || payload?.content || '').trim(),
      timestamp: new Date(timestamp),
      rawPayload: payload,
      detectedLanguage: String(payload?.language || '').trim() || undefined,
      metadata: {
        source: 'shopify_webhook',
      },
    };
  }
}
