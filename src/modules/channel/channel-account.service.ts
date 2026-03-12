import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ChannelAccount } from './channel-account.entity';

@Injectable()
export class ChannelAccountService {
  constructor(
    @InjectRepository(ChannelAccount)
    private readonly channelAccountRepository: Repository<ChannelAccount>,
  ) {}

  async resolveTikTokChannelAccount(input: {
    externalAccountId?: string;
    shopId?: string;
    accountName?: string;
  }): Promise<ChannelAccount> {
    const externalAccountId =
      sanitize(input.externalAccountId) ||
      sanitize(input.shopId) ||
      sanitize(process.env.TIKTOK_DEFAULT_EXTERNAL_ACCOUNT_ID) ||
      'tiktok_default';

    const shopId = sanitize(input.shopId) || null;

    let account = await this.channelAccountRepository.findOne({
      where: {
        channelType: 'tiktok',
        externalAccountId,
      },
    });

    if (!account && shopId) {
      account = await this.channelAccountRepository.findOne({
        where: {
          channelType: 'tiktok',
          shopId,
        },
      });
    }

    if (account) {
      return account;
    }

    const created = this.channelAccountRepository.create({
      channelType: 'tiktok',
      accountName:
        sanitize(input.accountName) || sanitize(process.env.TIKTOK_DEFAULT_ACCOUNT_NAME) || 'TikTok Channel',
      externalAccountId,
      shopId,
      status: 'active',
      accessToken: sanitize(process.env.TIKTOK_ACCESS_TOKEN) || null,
      tokenMetadataJson: {
        source: 'env',
        updatedAt: new Date().toISOString(),
      },
      metadataJson: {
        bootstrap: true,
      },
    });

    return this.channelAccountRepository.save(created);
  }

  async getTikTokSendConfig(channelAccountId?: string): Promise<{
    accessToken?: string;
    apiBaseUrl?: string;
    sendPath?: string;
    appKey?: string;
    appSecret?: string;
  }> {
    const envConfig = {
      accessToken: sanitize(process.env.TIKTOK_ACCESS_TOKEN),
      apiBaseUrl: sanitize(process.env.TIKTOK_API_BASE_URL),
      sendPath: sanitize(process.env.TIKTOK_SEND_PATH),
      appKey: sanitize(process.env.TIKTOK_APP_KEY),
      appSecret: sanitize(process.env.TIKTOK_APP_SECRET),
    };

    if (!channelAccountId) {
      return envConfig;
    }

    const account = await this.channelAccountRepository.findOne({
      where: {
        id: channelAccountId,
        channelType: 'tiktok',
      },
    });

    if (!account) {
      return envConfig;
    }

    return {
      accessToken: sanitize(account.accessToken) || envConfig.accessToken,
      apiBaseUrl: envConfig.apiBaseUrl,
      sendPath: envConfig.sendPath,
      appKey: envConfig.appKey,
      appSecret: envConfig.appSecret,
    };
  }
}

function sanitize(value: unknown): string {
  return String(value || '').trim();
}
