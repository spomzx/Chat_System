import { Injectable, OnModuleInit } from '@nestjs/common';
import { ChannelAdapter } from './channel.adapter.interface';
import { TikTokAdapter } from './tiktok.adapter';
import { ShopifyAdapter } from './shopify.adapter';

@Injectable()
export class ChannelAdapterManager implements OnModuleInit {
  private adapters = new Map<string, ChannelAdapter>();

  constructor(
    private readonly tiktokAdapter: TikTokAdapter,
    private readonly shopifyAdapter: ShopifyAdapter,
  ) {}

  onModuleInit() {
    // 注册所有渠道适配器
    this.registerAdapter(this.tiktokAdapter);
    this.registerAdapter(this.shopifyAdapter);
  }

  registerAdapter(adapter: ChannelAdapter) {
    this.adapters.set(adapter.getName(), adapter);
  }

  getAdapter(channel: string): ChannelAdapter | undefined {
    return this.adapters.get(channel);
  }

  getSupportedChannels(): string[] {
    return Array.from(this.adapters.keys());
  }
}