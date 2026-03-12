import { Injectable } from '@nestjs/common';
import { UnifiedInboundMessage } from '../../chat-domain/contracts';
import { TikTokWebhookPayload } from '../dto/tiktok-webhook.dto';
import { ChannelAccountService } from '../../channel/channel-account.service';
import { TikTokWebhookChannelAdapter } from '../../../channels/adapters/tiktok';

@Injectable()
export class TikTokWebhookAdapter {
  private readonly channelAdapter = new TikTokWebhookChannelAdapter();

  constructor(private readonly channelAccountService: ChannelAccountService) {}

  async toUnifiedInboundMessage(
    payload: TikTokWebhookPayload,
  ): Promise<UnifiedInboundMessage> {
    const channelAccount = await this.channelAccountService.resolveTikTokChannelAccount({
      externalAccountId: String(
        payload?.store_id || payload?.storeId || payload?.shop_id || payload?.shopId || '',
      ).trim(),
      shopId: String(payload?.shop_id || payload?.shopId || '').trim() || undefined,
      accountName: String(
        payload?.shop_name ||
          payload?.store_name ||
          payload?.storeName ||
          payload?.shopName ||
          'TikTok Channel',
      ).trim(),
    });

    return this.channelAdapter.toUnifiedInboundMessage(payload, channelAccount.id);
  }
}
