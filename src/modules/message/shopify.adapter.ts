import { Injectable } from '@nestjs/common';
import { ChannelAdapter } from './channel.adapter.interface';
import { ChannelSendParams, ChannelSendResult } from './types/channel-message.types';

@Injectable()
export class ShopifyAdapter implements ChannelAdapter {
  // 这里未来换成真实 Shopify 发信即可
  async sendMessage(params: ChannelSendParams): Promise<ChannelSendResult> {
    // ✅ 正常返回
    return {
      ok: true,
      externalMessageId: `shopify_${Date.now()}`,
    };
  }

  getName(): string {
    return 'SHOPIFY';
  }
}
