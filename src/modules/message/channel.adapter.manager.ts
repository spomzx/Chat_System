import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChannelAdapter } from './channel.adapter.interface';
import { TikTokAdapter } from './tiktok.adapter';
import { ShopifyAdapter } from './shopify.adapter';
import { MockAdapter } from './mock.adapter';
import type { Configuration } from '../../config/configuration';

@Injectable()
export class ChannelAdapterManager implements OnModuleInit {
  private readonly logger = new Logger(ChannelAdapterManager.name);
  private adapters = new Map<string, ChannelAdapter>();

  constructor(
    private readonly tiktokAdapter: TikTokAdapter,
    private readonly shopifyAdapter: ShopifyAdapter,
    private readonly mockAdapter: MockAdapter,
    private readonly configService: ConfigService<Configuration>,
  ) {}

  onModuleInit() {
    // 注册所有渠道适配器
    this.registerAdapter(this.tiktokAdapter);
    this.registerAdapter(this.shopifyAdapter);
    this.registerAdapter(this.mockAdapter);
    const mode = this.configService.get<string>('OUTBOUND_SENDER_MODE') || 'real';
    this.logger.log(`ChannelAdapterManager initialized, OUTBOUND_SENDER_MODE=${mode}`);
  }

  registerAdapter(adapter: ChannelAdapter) {
    const name = adapter.getName();
    this.adapters.set(name, adapter);
    this.adapters.set(name.toLowerCase(), adapter);
    this.adapters.set(name.toUpperCase(), adapter);

    if (name.toLowerCase() === 'tiktok') {
      this.adapters.set('TIKTOK_SHOP', adapter);
      this.adapters.set('tiktok_shop', adapter);
    }
  }

  /**
   * 获取适配器。
   * 当 OUTBOUND_SENDER_MODE=mock 时，对所有渠道返回 MockAdapter（不访问真实 API）。
   * 当 OUTBOUND_SENDER_MODE=real 时，按渠道名称返回真实适配器。
   */
  getAdapter(channel: string): ChannelAdapter | undefined {
    const mode = this.configService.get<string>('OUTBOUND_SENDER_MODE') || 'real';
    if (mode === 'mock') {
      return this.mockAdapter;
    }
    return this.adapters.get(channel);
  }

  getSupportedChannels(): string[] {
    return Array.from(this.adapters.keys());
  }
}
