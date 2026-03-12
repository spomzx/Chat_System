import { TikTokChannelService } from './tiktok.service';
import { TikTokSendRequest, TikTokSendResult } from './tiktok.types';

export class TikTokMessageSender {
  private readonly service = new TikTokChannelService();

  private resolveSendMode(): 'real' | 'mock' {
    const mode = String(process.env.TIKTOK_SENDER_MODE || '').trim().toLowerCase();
    if (mode === 'real') return 'real';
    if (mode === 'mock') return 'mock';
    return 'real';
  }

  private shouldMockFail(request: TikTokSendRequest): boolean {
    const failByText = String(request.translatedContent || request.text || '')
      .toLowerCase()
      .includes('[mock_fail]');
    const failByMetadata = Boolean(request?.metadata?.mockSendFailure);
    return failByText || failByMetadata;
  }

  private buildMockResult(request: TikTokSendRequest): TikTokSendResult {
    if (this.shouldMockFail(request)) {
      return {
        ok: false,
        error: 'mock_send_failed',
        errorMessage: 'mock sender forced failure',
        providerResponse: {
          mode: 'mock',
          status: 'failed',
          reason: 'forced_failure',
        },
        rawResponse: {
          mode: 'mock',
          request,
          failed: true,
        },
      };
    }

    const fakeExternalMessageId =
      request.messageId || `tt_mock_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    return {
      ok: true,
      externalMessageId: fakeExternalMessageId,
      providerResponse: {
        mode: 'mock',
        status: 'sent',
      },
      rawResponse: {
        mode: 'mock',
        request,
        externalMessageId: fakeExternalMessageId,
      },
    };
  }

  async send(
    request: TikTokSendRequest,
    configInput: {
      accessToken?: string;
      apiBaseUrl?: string;
      sendPath?: string;
      appKey?: string;
      appSecret?: string;
    },
  ): Promise<TikTokSendResult> {
    if (this.resolveSendMode() === 'mock') {
      return this.buildMockResult(request);
    }

    const configResult = this.service.resolveSendConfig(configInput);
    if (!configResult.ok) {
      return {
        ok: false,
        error: configResult.error,
        errorMessage: String(configResult.error),
      };
    }

    const endpoint = this.service.buildSendEndpoint(configResult.config);
    const payload = this.service.buildSendPayload(request);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${configResult.config.accessToken}`,
          ...(configResult.config.appKey
            ? { 'X-TIKTOK-APP-KEY': configResult.config.appKey }
            : {}),
        },
        body: JSON.stringify(payload),
      });

      const rawResponse = await response.json().catch(() => null);
      if (!response.ok) {
        return {
          ok: false,
          error: rawResponse || `HTTP_${response.status}`,
          errorMessage:
            typeof rawResponse === 'string'
              ? rawResponse
              : `HTTP_${response.status}`,
          providerResponse: rawResponse,
          rawResponse,
        };
      }

      const externalMessageId =
        rawResponse?.data?.message_id ||
        rawResponse?.message_id ||
        rawResponse?.id ||
        rawResponse?.externalMessageId;

      return {
        ok: true,
        externalMessageId: externalMessageId ? String(externalMessageId) : undefined,
        providerResponse: rawResponse,
        rawResponse,
      };
    } catch (error) {
      return {
        ok: false,
        error,
        errorMessage: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
