import { Injectable } from '@nestjs/common';
import { ChannelAdapter } from './channel.adapter.interface';

@Injectable()
export class TikTokAdapter implements ChannelAdapter {
  private failCount = 0;
  private maxFails = 0; // 模拟失败2次后成功

  // 这里未来换成真实 TikTok 发信即可
  async sendMessage(params: {
    storeId: string;
    conversationId: string;
    text: string;
  }): Promise<{ ok: boolean; externalMessageId?: string; error?: any }> {

    // 模拟失败情况
    if (this.failCount < this.maxFails) {
      this.failCount++;
      console.log(`TikTokAdapter: 模拟发送失败 ${this.failCount}/${this.maxFails}`);
      return {
        ok: false,
        error: '模拟发送失败',
      };
    }

    // 重置失败计数
    this.failCount = 0;

    // ✅ 正常返回
    console.log('TikTokAdapter: 发送成功');
    return {
      ok: true,
      externalMessageId: `tk_${Date.now()}`,
    };
  }
  
  getName(): string {
    return 'TIKTOK_SHOP';
  }
}
