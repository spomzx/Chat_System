import { Injectable } from '@nestjs/common';
import { ChannelAdapter } from './channel.adapter.interface';
import { ChannelSendParams, ChannelSendResult } from './types/channel-message.types';
import { DebugService } from '../../common/debug/debug.service';

@Injectable()
export class TikTokAdapter implements ChannelAdapter {
  constructor(private readonly debugService: DebugService) {}

  async sendMessage(params: ChannelSendParams): Promise<ChannelSendResult> {
    const config = this.resolveConfig();
    if (!config.ok) {
      this.debugService.log({
        stage: 'tiktok_config_missing',
        conversationId: params.conversationId,
        messageId: params.externalMessageId || null,
        input: { storeId: params.storeId },
        decision: { ok: false },
        output: { error: config.error },
      });
      return { ok: false, error: config.error };
    }

    const endpoint = this.resolveSendEndpoint(config.baseUrl);
    if (!endpoint) {
      this.debugService.log({
        stage: 'tiktok_endpoint_todo',
        conversationId: params.conversationId,
        messageId: params.externalMessageId || null,
        input: { baseUrl: config.baseUrl },
        decision: { ok: false },
        output: { error: 'TIKTOK_SEND_ENDPOINT_UNDEFINED' },
      });
      return { ok: false, error: 'TIKTOK_SEND_ENDPOINT_UNDEFINED' };
    }

    const payload = this.buildSendPayload(params);
    this.debugService.log({
      stage: 'outbound_send_attempt',
      conversationId: params.conversationId,
      messageId: params.externalMessageId || null,
      input: { storeId: params.storeId, customerId: params.customerId || null },
      decision: { endpoint },
      output: { payload },
    });
    const authHeaders = this.buildAuthHeaders(config);
    const signed = this.signRequest('POST', endpoint, payload, config);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
          ...signed.headers,
        },
        body: JSON.stringify(payload),
      });

      const rawResponse = await response.json().catch(() => null);

      if (!response.ok) {
        return {
          ok: false,
          error: rawResponse || `HTTP_${response.status}`,
          rawResponse,
        };
      }

      const externalMessageId =
        rawResponse?.externalMessageId || rawResponse?.message_id || rawResponse?.id;

      return {
        ok: true,
        externalMessageId: externalMessageId ? String(externalMessageId) : undefined,
        rawResponse,
      };
    } catch (error) {
      return { ok: false, error };
    }
  }

  private resolveConfig():
    | {
        ok: true;
        appKey: string;
        appSecret: string;
        accessToken: string;
        baseUrl: string;
      }
    | { ok: false; error: string } {
    const appKey = String(process.env.TIKTOK_APP_KEY || '').trim();
    const appSecret = String(process.env.TIKTOK_APP_SECRET || '').trim();
    const accessToken = String(process.env.TIKTOK_ACCESS_TOKEN || '').trim();
    const baseUrl = String(process.env.TIKTOK_API_BASE_URL || '').trim();

    if (!appKey) return { ok: false, error: 'TIKTOK_APP_KEY_NOT_CONFIGURED' };
    if (!appSecret) return { ok: false, error: 'TIKTOK_APP_SECRET_NOT_CONFIGURED' };
    if (!accessToken)
      return { ok: false, error: 'TIKTOK_ACCESS_TOKEN_NOT_CONFIGURED' };
    if (!baseUrl) return { ok: false, error: 'TIKTOK_API_BASE_URL_NOT_CONFIGURED' };

    return { ok: true, appKey, appSecret, accessToken, baseUrl };
  }

  private resolveSendEndpoint(baseUrl: string): string {
    // TODO: fill in the real TikTok send-message path once confirmed.
    const path = String(process.env.TIKTOK_SEND_PATH || '').trim();
    if (!path) return '';
    return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
  }

  private buildSendPayload(params: ChannelSendParams): Record<string, unknown> {
    return {
      conversationId: params.conversationId,
      storeId: params.storeId,
      customerId: params.customerId || undefined,
      text: params.text,
      externalMessageId: params.externalMessageId || undefined,
      metadata: params.metadata || undefined,
    };
  }

  private buildAuthHeaders(config: {
    appKey: string;
    accessToken: string;
  }): Record<string, string> {
    // TODO: confirm required TikTok auth headers and replace placeholders.
    return {
      Authorization: `Bearer ${config.accessToken}`,
      'X-TIKTOK-APP-KEY': config.appKey,
    };
  }

  private signRequest(
    _method: 'POST' | 'GET',
    _endpoint: string,
    _payload: Record<string, unknown>,
    _config: { appKey: string; appSecret: string },
  ): { headers: Record<string, string> } {
    // TODO: implement TikTok request signing once algorithm is confirmed.
    return { headers: {} };
  }

  getName(): string {
    return 'TIKTOK_SHOP';
  }
}
