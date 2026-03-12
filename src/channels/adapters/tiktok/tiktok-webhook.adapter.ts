import { UnifiedInboundMessage } from '../../../modules/chat-domain/contracts';
import { TikTokChannelService } from './tiktok.service';

export class TikTokWebhookChannelAdapter {
  private readonly service = new TikTokChannelService();

  toUnifiedInboundMessage(
    payload: Record<string, unknown>,
    channelAccountId: string,
  ): UnifiedInboundMessage {
    const normalized = this.service.normalizeWebhookPayload(payload, channelAccountId);

    return {
      channelType: 'tiktok',
      channelAccountId: normalized.channelAccountId,
      externalConversationId: normalized.externalConversationId,
      externalMessageId: normalized.externalMessageId,
      externalCustomerId: normalized.externalCustomerId,
      senderId: normalized.senderId,
      senderName: normalized.senderName,
      senderType: normalized.senderType,
      contentType: normalized.content.contentType,
      content: normalized.content.text,
      timestamp: normalized.timestamp,
      rawPayload: normalized.rawPayload,
      detectedLanguage: normalized.detectedLanguage,
      attachments: normalized.content.attachments,
      metadata: normalized.metadata,
    };
  }
}
