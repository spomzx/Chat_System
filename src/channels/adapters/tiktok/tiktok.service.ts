import {
  TikTokNormalizedContent,
  TikTokSendConfig,
  TikTokSendRequest,
  TikTokWebhookNormalized,
} from './tiktok.types';

export class TikTokChannelService {
  normalizeWebhookPayload(
    payload: Record<string, unknown>,
    channelAccountId: string,
  ): TikTokWebhookNormalized {
    const now = Date.now();
    const messageNode = asObject(payload?.message) || asObject(payload?.content);
    const conversationNode = asObject(payload?.conversation);
    const senderNode = asObject(payload?.sender);
    const customerNode = asObject(payload?.customer);

    const content = this.normalizeContent(payload, messageNode);

    return {
      channelType: 'tiktok',
      channelAccountId: sanitize(
        channelAccountId ||
          asString(payload?.channelAccountId) ||
          asString(payload?.store_id) ||
          asString(payload?.storeId) ||
          asString(payload?.shop_id) ||
          asString(payload?.shopId) ||
          'tiktok_default',
      ),
      externalConversationId: sanitize(
        asString(conversationNode?.id) ||
          asString(payload?.conversation_id) ||
          asString(payload?.conversationId) ||
          `tt_conv_${now}`,
      ),
      externalMessageId: sanitize(
        asString(messageNode?.id) ||
          asString(payload?.message_id) ||
          asString(payload?.messageId) ||
          `tt_msg_${now}`,
      ),
      externalCustomerId: sanitize(
        asString(customerNode?.id) ||
          asString(senderNode?.id) ||
          asString(payload?.customer_id) ||
          asString(payload?.customerId) ||
          asString(payload?.sender_id) ||
          asString(payload?.senderId) ||
          'unknown_customer',
      ),
      senderId: sanitize(
        asString(senderNode?.id) ||
          asString(customerNode?.id) ||
          asString(payload?.sender_id) ||
          asString(payload?.senderId) ||
          'unknown_sender',
      ),
      senderName: sanitize(
        asString(senderNode?.name) ||
          asString(customerNode?.display_name) ||
          asString(customerNode?.name) ||
          asString(payload?.customer_display_name) ||
          asString(payload?.customerDisplayName) ||
          asString(payload?.customer_name) ||
          asString(payload?.customerName) ||
          'TikTok Customer',
      ),
      senderType: resolveSenderType(
        asString(senderNode?.type) || asString(payload?.sender_type),
      ),
      timestamp: resolveTimestamp(
        payload?.timestamp || messageNode?.timestamp || payload?.event_time,
      ),
      content,
      detectedLanguage:
        sanitize(
          asString(messageNode?.language) ||
            asString(payload?.language) ||
            asString(payload?.detectedLanguage),
        ) || undefined,
      rawPayload: payload,
      metadata: {
        source: 'tiktok_webhook',
      },
    };
  }

  resolveSendConfig(configSource: {
    accessToken?: string;
    apiBaseUrl?: string;
    sendPath?: string;
    appKey?: string;
    appSecret?: string;
  }): { ok: true; config: TikTokSendConfig } | { ok: false; error: string } {
    const accessToken = sanitize(configSource.accessToken || '');
    const apiBaseUrl = sanitize(configSource.apiBaseUrl || '');
    const sendPath = sanitize(
      configSource.sendPath || '/open_api/v1.3/customer_service/message/send',
    );

    if (!accessToken) {
      return { ok: false, error: 'TIKTOK_ACCESS_TOKEN_NOT_CONFIGURED' };
    }
    if (!apiBaseUrl) {
      return { ok: false, error: 'TIKTOK_API_BASE_URL_NOT_CONFIGURED' };
    }

    return {
      ok: true,
      config: {
        accessToken,
        apiBaseUrl,
        sendPath,
        appKey: sanitize(configSource.appKey || '') || undefined,
        appSecret: sanitize(configSource.appSecret || '') || undefined,
      },
    };
  }

  buildSendEndpoint(config: TikTokSendConfig): string {
    const base = config.apiBaseUrl.replace(/\/+$/, '');
    const path = config.sendPath.replace(/^\/+/, '');
    return `${base}/${path}`;
  }

  buildSendPayload(request: TikTokSendRequest): Record<string, unknown> {
    return {
      conversation_id: request.conversationId,
      receiver_id: request.customerId,
      message_type: 'text',
      content: {
        text: request.text,
      },
      client_message_id: request.replyToMessageId || undefined,
      metadata: request.metadata || undefined,
    };
  }

  private normalizeContent(
    payload: Record<string, unknown>,
    messageNode: Record<string, unknown>,
  ): TikTokNormalizedContent {
    const rawText = sanitize(
      asString(messageNode?.text) ||
        asString(payload?.text) ||
        asString(payload?.content),
    );

    const attachmentList = Array.isArray(payload?.attachments)
      ? payload.attachments
      : Array.isArray(messageNode?.attachments)
        ? messageNode.attachments
        : [];

    const attachments = attachmentList
      .map((raw) => asObject(raw))
      .filter(Boolean)
      .map((item) => ({
        type: sanitize(asString(item.type) || asString(item.mime_type)) || undefined,
        url: sanitize(asString(item.url) || asString(item.media_url)) || undefined,
        name: sanitize(asString(item.name) || asString(item.filename)) || undefined,
        size: Number.isFinite(Number(item.size)) ? Number(item.size) : undefined,
        metadata: item,
      }));

    const contentType = resolveContentType(
      sanitize(
        asString(messageNode?.content_type) ||
          asString(payload?.content_type) ||
          asString(payload?.message_type),
      ),
      rawText,
      attachments,
    );

    const text = rawText || (contentType === 'text' ? '[empty text message]' : '[non-text message]');

    return {
      contentType,
      text,
      attachments: attachments.length ? attachments : undefined,
    };
  }
}

function resolveContentType(
  hint: string,
  text: string,
  attachments: Array<Record<string, unknown>>,
): TikTokNormalizedContent['contentType'] {
  const normalized = hint.toLowerCase();
  if (normalized === 'text') return 'text';
  if (normalized.includes('image') || normalized.includes('photo')) return 'image';
  if (normalized.includes('file') || normalized.includes('document')) return 'file';
  if (normalized.includes('event')) return 'event';
  if (text) return 'text';
  if (attachments.length) {
    const firstType = sanitize(String(attachments[0].type || '')).toLowerCase();
    if (firstType.includes('image')) return 'image';
    return 'file';
  }
  return 'text';
}

function resolveSenderType(raw: string): 'customer' | 'system' | 'unknown' {
  const normalized = sanitize(raw).toLowerCase();
  if (!normalized) return 'customer';
  if (['customer', 'buyer', 'user'].includes(normalized)) return 'customer';
  if (['system', 'bot'].includes(normalized)) return 'system';
  return 'unknown';
}

function resolveTimestamp(value: unknown): Date {
  if (typeof value === 'number') {
    const asMs = value > 10_000_000_000 ? value : value * 1000;
    return new Date(asMs);
  }
  if (typeof value === 'string' && value.trim()) {
    const asNum = Number(value);
    if (Number.isFinite(asNum)) {
      return resolveTimestamp(asNum);
    }
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

function sanitize(value: string): string {
  return String(value || '').trim();
}

function asString(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : '';
}

function asObject(value: unknown): Record<string, any> {
  return value && typeof value === 'object' ? (value as Record<string, any>) : {};
}
