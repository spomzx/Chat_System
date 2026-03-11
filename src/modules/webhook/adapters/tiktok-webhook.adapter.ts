import { Injectable } from '@nestjs/common';
import { UnifiedInboundMessage } from '../../chat-domain/contracts';
import { TikTokWebhookPayload } from '../dto/tiktok-webhook.dto';

@Injectable()
export class TikTokWebhookAdapter {
  toUnifiedInboundMessage(payload: TikTokWebhookPayload): UnifiedInboundMessage {
    const timestamp = Date.now();
    const externalConversationId = String(
      payload?.conversation_id || payload?.conversationId || `tt_conv_${timestamp}`,
    ).trim();
    const externalMessageId = String(
      payload?.message_id || payload?.messageId || `tt_msg_${timestamp}`,
    ).trim();

    return {
      channelType: 'TIKTOK_SHOP',
      channelAccountId: String(
        payload?.store_id || payload?.storeId || 'unknown_store',
      ).trim(),
      externalConversationId,
      externalMessageId,
      externalCustomerId: String(
        payload?.customer_id || payload?.customerId || 'unknown_customer',
      ).trim(),
      senderId: String(
        payload?.customer_id || payload?.customerId || 'unknown_customer',
      ).trim(),
      senderName: String(
        payload?.customer_display_name ||
          payload?.customerDisplayName ||
          payload?.customer_name ||
          payload?.customerName ||
          'Unknown Customer',
      ).trim(),
      senderType: 'customer',
      contentType: 'text',
      content: String(payload?.content?.text || payload?.text || '').trim(),
      timestamp: new Date(timestamp),
      rawPayload: payload,
      detectedLanguage: String(
        payload?.content?.language || payload?.language || '',
      ).trim() || undefined,
      metadata: {
        source: 'tiktok_webhook',
      },
    };
  }
}
