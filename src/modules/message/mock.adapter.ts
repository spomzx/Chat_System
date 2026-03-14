import { Injectable, Logger } from '@nestjs/common';
import { ChannelAdapter } from './channel.adapter.interface';
import { ChannelSendParams, ChannelSendResult } from './types/channel-message.types';

/**
 * MockAdapter — Outbound Sandbox Sender (v1.8.1)
 *
 * 用途：OUTBOUND_SENDER_MODE=mock 时替代真实渠道，模拟发送成功。
 * 不访问任何真实 API，直接返回 mock 成功结果。
 *
 * 支持受控失败测试：消息文本包含 [mock_fail] 则模拟失败。
 */
@Injectable()
export class MockAdapter implements ChannelAdapter {
  private readonly logger = new Logger(MockAdapter.name);

  async sendMessage(params: ChannelSendParams): Promise<ChannelSendResult> {
    const text = String(params.text || '').toLowerCase();
    const shouldFail = text.includes('[mock_fail]');
    const sentAt = new Date().toISOString();

    if (shouldFail) {
      this.logger.warn(
        `MockAdapter forced failure: conversationId=${params.conversationId}`,
      );
      return {
        ok: false,
        error: 'mock_send_failed',
        errorMessage: 'Mock sender forced failure via [mock_fail] keyword',
        providerResponse: { provider: 'mock', status: 'failed', sentAt },
        rawResponse: { provider: 'mock', conversationId: params.conversationId, failed: true },
      };
    }

    const externalMessageId = `mock_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    this.logger.log(
      `MockAdapter send success: conversationId=${params.conversationId}, externalMessageId=${externalMessageId}`,
    );

    return {
      ok: true,
      externalMessageId,
      providerResponse: { provider: 'mock', status: 'sent', sentAt },
      rawResponse: {
        provider: 'mock',
        conversationId: params.conversationId,
        customerId: params.customerId,
        text: params.text,
        externalMessageId,
        sentAt,
      },
    };
  }

  getName(): string {
    return 'mock';
  }
}
