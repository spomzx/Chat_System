import { Injectable } from '@nestjs/common';
import { ChannelAdapter } from './channel.adapter.interface';

@Injectable()
export class ShopifyAdapter implements ChannelAdapter {
  // 这里未来换成真实 Shopify 发信即可
  async sendMessage(params: {
    storeId: string;
    conversationId: string;
    text: string;
  }): Promise<{ ok: boolean; externalMessageId?: string; error?: any }> {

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