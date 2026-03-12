import { Injectable } from '@nestjs/common';
import { ChannelAdapter } from './channel.adapter.interface';
import { ChannelSendParams, ChannelSendResult } from './types/channel-message.types';
import { DebugService } from '../../common/debug/debug.service';
import { ChannelAccountService } from '../channel/channel-account.service';
import { TikTokMessageSender } from '../../channels/adapters/tiktok';

@Injectable()
export class TikTokAdapter implements ChannelAdapter {
  private readonly sender = new TikTokMessageSender();

  constructor(
    private readonly debugService: DebugService,
    private readonly channelAccountService: ChannelAccountService,
  ) {}

  async sendMessage(params: ChannelSendParams): Promise<ChannelSendResult> {
    const config = await this.channelAccountService.getTikTokSendConfig(
      String(params.storeId || '').trim() || undefined,
    );

    const sendResult = await this.sender.send(
      {
        channelType: 'tiktok',
        channelAccountId: String(params.storeId || '').trim(),
        conversationId: params.conversationId,
        messageId: params.messageId,
        customerId: params.customerId,
        targetLanguage: params.targetLanguage,
        originalContent: params.originalContent,
        translatedContent: params.translatedContent,
        translationProvider: params.translationProvider,
        text: params.text,
        replyToMessageId: params.externalMessageId,
        metadata: params.metadata,
      },
      {
        accessToken: config.accessToken,
        apiBaseUrl: config.apiBaseUrl,
        sendPath: config.sendPath,
        appKey: config.appKey,
        appSecret: config.appSecret,
      },
    );

    if (!sendResult.ok) {
      this.debugService.log({
        stage: 'outbound_send_failed',
        conversationId: params.conversationId,
        messageId: params.externalMessageId || null,
        input: {
          storeId: params.storeId,
          customerId: params.customerId || null,
        },
        decision: { ok: false },
        output: { error: sendResult.error },
      });
      return {
        ok: false,
        error: sendResult.error,
        errorMessage: sendResult.errorMessage || String(sendResult.error || 'send_failed'),
        providerResponse: sendResult.providerResponse,
        rawResponse: sendResult.rawResponse,
      };
    }

    this.debugService.log({
      stage: 'outbound_send_success',
      conversationId: params.conversationId,
      messageId: params.externalMessageId || null,
      input: { storeId: params.storeId, customerId: params.customerId || null },
      decision: { channel: 'tiktok' },
      output: { externalMessageId: sendResult.externalMessageId || null },
    });

    return {
      ok: true,
      externalMessageId: sendResult.externalMessageId,
      providerResponse: sendResult.providerResponse,
      rawResponse: sendResult.rawResponse,
    };
  }

  getName(): string {
    return 'tiktok';
  }
}
