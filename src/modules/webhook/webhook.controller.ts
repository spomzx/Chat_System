import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { createHmac, timingSafeEqual } from 'crypto';
import { MessageService } from '../message/message.service';
import { EventsService } from '../events/events.service';
import { DebugService } from '../../common/debug/debug.service';
import type {
  NormalizedTikTokWebhook,
  TikTokWebhookPayload,
} from './dto/tiktok-webhook.dto';

@Controller({ path: 'webhook', version: '1' })
export class WebhookController {
  private readonly webhookSecret = process.env.WEBHOOK_SECRET || '';
  private readonly tiktokWebhookSecret = process.env.TIKTOK_WEBHOOK_SECRET || '';
  private readonly webhookToleranceSec = Number(
    process.env.WEBHOOK_TOLERANCE_SEC || 300,
  );
  private readonly replayWindowMs = this.webhookToleranceSec * 1000;
  private readonly replayCache = new Map<string, number>();

  constructor(
    private readonly messageService: MessageService,
    private readonly events: EventsService,
    private readonly debugService: DebugService,
  ) {}

  private resolveCountrySource(body: any): string {
    return String(
      body?.country_source ??
        body?.countrySource ??
        body?.country ??
        body?.country_code ??
        body?.countryCode ??
        '',
    ).trim();
  }

  private normalizeTikTokWebhook(body: TikTokWebhookPayload): NormalizedTikTokWebhook {
    const conversationId = String(
      body?.conversation_id ?? body?.conversationId ?? 'unknown_conv',
    ).trim();
    const externalMessageId = String(
      body?.message_id ?? body?.messageId ?? `in_${Date.now()}`,
    ).trim();
    const storeId = String(body?.store_id ?? body?.storeId ?? 'unknown_store').trim();
    const customerId = String(body?.customer_id ?? body?.customerId ?? '').trim();
    const customerDisplayName = String(
      body?.customer_display_name ?? body?.customerName ?? body?.customerDisplayName ?? '',
    ).trim();
    const language = String(body?.content?.language ?? body?.language ?? '').trim();
    const text = String(body?.content?.text ?? body?.text ?? '').trim();

    return {
      conversationId: conversationId || 'unknown_conv',
      externalMessageId: externalMessageId || `in_${Date.now()}`,
      storeId: storeId || 'unknown_store',
      customerId: customerId || undefined,
      customerDisplayName: customerDisplayName || undefined,
      language: language || undefined,
      text,
      rawPayload: body,
    };
  }

  @Post('/webhook/tiktok')
  async tiktok(@Req() req: Request, @Body() body: TikTokWebhookPayload) {
    this.assertTikTokConfig();
    this.verifyTikTokWebhookRequest(req, body);
    const normalized = this.normalizeTikTokWebhook(body);

    this.debugService.log({
      stage: 'webhook_received',
      conversationId: normalized.conversationId,
      messageId: normalized.externalMessageId,
      input: {
        channel: 'TIKTOK_SHOP',
        storeId: normalized.storeId,
      },
      decision: { verified: true },
      output: null,
    });

    const result = await this.messageService.ingestInbound({
      channel: 'TIKTOK_SHOP',
      storeId: normalized.storeId,
      customerId: normalized.customerId,
      customerDisplayName: normalized.customerDisplayName,
      language: normalized.language,
      countrySource: this.resolveCountrySource(body),
      conversationId: normalized.conversationId,
      externalMessageId: normalized.externalMessageId,
      content: { text: normalized.text, language: normalized.language },
      rawPayload: normalized.rawPayload,
    });

    this.events.emit({
      type: 'message.new',
      conversationId: result.conversationId,
    });
    return result;
  }

  @Post('/webhook/shopify')
  async shopify(@Req() req: Request, @Body() body: any) {
    this.verifyWebhookRequest(req, body, this.webhookSecret, 'shopify');

    const conversationId =
      body?.conversation_id ??
      body?.conversationId ??
      body?.id ??
      'unknown_conv';

    const channelMessageId = body?.message_id ?? body?.id ?? `in_${Date.now()}`;

    this.debugService.log({
      stage: 'webhook_received',
      conversationId: String(conversationId || ''),
      messageId: String(channelMessageId || ''),
      input: {
        channel: 'SHOPIFY',
        storeId: body?.store_id ?? body?.shop_id ?? 'unknown_store',
      },
      decision: { verified: true },
      output: null,
    });

    const result = await this.messageService.ingestInbound({
      channel: 'SHOPIFY',
      storeId: body?.store_id ?? body?.shop_id ?? 'unknown_store',
      countrySource: this.resolveCountrySource(body),
      conversationId: conversationId,
      externalMessageId: String(channelMessageId || ''),
      content: body,
    });

    // ✅ 推送实时事件
    this.events.emit({
      type: 'message.new',
      conversationId: result.conversationId,
    });

    return result;
  }

  private verifyTikTokWebhookRequest(
    req: Request,
    body: TikTokWebhookPayload,
  ): void {
    if (!this.tiktokWebhookSecret) {
      throw new ServiceUnavailableException('TIKTOK_WEBHOOK_SECRET is required');
    }

    this.verifyWebhookRequest(req, body, this.tiktokWebhookSecret, 'tiktok');
  }

  private verifyWebhookRequest(
    req: Request,
    body: any,
    secret: string,
    provider: 'tiktok' | 'shopify',
  ): void {
    if (!secret) {
      throw new ServiceUnavailableException('WEBHOOK_SECRET is required');
    }

    const signature = this.getHeader(req, [
      'x-webhook-signature',
      'x-signature',
      'x-tiktok-signature',
      'x-shopify-signature',
    ]);
    const timestampRaw = this.getHeader(req, [
      'x-webhook-timestamp',
      'x-timestamp',
    ]);
    const requestId = this.getHeader(req, ['x-webhook-id', 'x-request-id']);

    if (!signature) {
      throw new UnauthorizedException('missing webhook signature');
    }
    if (!timestampRaw) {
      throw new UnauthorizedException('missing webhook timestamp');
    }

    const timestamp = Number(timestampRaw);
    if (!Number.isFinite(timestamp)) {
      throw new BadRequestException('invalid webhook timestamp');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > this.webhookToleranceSec) {
      throw new UnauthorizedException('webhook timestamp expired');
    }

    const normalizedSignature = signature.startsWith('sha256=')
      ? signature.substring(7)
      : signature;
    const payload = `${timestamp}.${JSON.stringify(body ?? {})}`;
    const expected =
      provider === 'tiktok'
        ? this.buildTikTokSignature(secret, payload)
        : createHmac('sha256', secret).update(payload).digest('hex');

    const expectedBuffer = Buffer.from(expected, 'hex');
    const receivedBuffer = Buffer.from(normalizedSignature, 'hex');
    const signatureValid =
      expectedBuffer.length === receivedBuffer.length &&
      timingSafeEqual(expectedBuffer, receivedBuffer);
    if (!signatureValid) {
      throw new UnauthorizedException('invalid webhook signature');
    }

    this.cleanupReplayCache();
    const requestScope = `${req.method}:${req.path}`;
    const replayKey = requestId
      ? `id:${requestScope}:${requestId}`
      : `sig:${requestScope}:${timestamp}:${normalizedSignature}`;
    if (this.replayCache.has(replayKey)) {
      throw new UnauthorizedException('replayed webhook request');
    }
    this.replayCache.set(replayKey, Date.now() + this.replayWindowMs);
  }

  private buildTikTokSignature(secret: string, payload: string): string {
    this.debugService.log({
      stage: 'tiktok_signature_todo',
      conversationId: null,
      messageId: null,
      input: { payloadLength: payload.length },
      decision: { algorithm: 'sha256-hmac-placeholder' },
      output: null,
    });
    // TODO: confirm TikTok webhook signature algorithm and update this method.
    return createHmac('sha256', secret).update(payload).digest('hex');
  }

  private assertTikTokConfig(): void {
    const missing: string[] = [];
    if (!String(process.env.TIKTOK_APP_KEY || '').trim()) missing.push('TIKTOK_APP_KEY');
    if (!String(process.env.TIKTOK_APP_SECRET || '').trim()) missing.push('TIKTOK_APP_SECRET');
    if (!String(process.env.TIKTOK_ACCESS_TOKEN || '').trim()) missing.push('TIKTOK_ACCESS_TOKEN');
    if (!String(process.env.TIKTOK_WEBHOOK_SECRET || '').trim()) missing.push('TIKTOK_WEBHOOK_SECRET');
    if (!String(process.env.TIKTOK_API_BASE_URL || '').trim()) missing.push('TIKTOK_API_BASE_URL');

    if (missing.length) {
      this.debugService.log({
        stage: 'tiktok_config_missing',
        conversationId: null,
        messageId: null,
        input: { missing },
        decision: { ok: false },
        output: null,
      });
      throw new ServiceUnavailableException(
        `TikTok config missing: ${missing.join(', ')}`,
      );
    }
  }

  @Post('/webhook/tiktok/test')
  async tiktokTest(@Body() body: TikTokWebhookPayload) {
    if (!this.isDebugEnabled()) {
      throw new UnauthorizedException('debug mode required');
    }
    this.assertTikTokConfig();

    const testBody: TikTokWebhookPayload = {
      ...body,
      conversationId:
        body?.conversationId || body?.conversation_id || `test_conv_${Date.now()}`,
      messageId: body?.messageId || body?.message_id || `test_msg_${Date.now()}`,
    };
    const normalized = this.normalizeTikTokWebhook(testBody);
    this.debugService.log({
      stage: 'webhook_received',
      conversationId: normalized.conversationId,
      messageId: normalized.externalMessageId,
      input: {
        channel: 'TIKTOK_SHOP',
        storeId: normalized.storeId,
        test: true,
      },
      decision: { verified: false },
      output: null,
    });

    const result = await this.messageService.ingestInbound({
      channel: 'TIKTOK_SHOP',
      storeId: normalized.storeId,
      customerId: normalized.customerId,
      customerDisplayName: normalized.customerDisplayName,
      language: normalized.language,
      countrySource: this.resolveCountrySource(body),
      conversationId: normalized.conversationId,
      externalMessageId: normalized.externalMessageId,
      content: { text: normalized.text, language: normalized.language },
      rawPayload: normalized.rawPayload,
    });

    this.events.emit({
      type: 'message.new',
      conversationId: result.conversationId,
    });

    return {
      conversationId: result.conversationId,
      messageId: result.messageId,
      normalizedMessage: {
        conversationId: normalized.conversationId,
        externalMessageId: normalized.externalMessageId,
        storeId: normalized.storeId,
        customerId: normalized.customerId || null,
        customerDisplayName: normalized.customerDisplayName || null,
        language: normalized.language || null,
        text: normalized.text,
      },
    };
  }

  private isDebugEnabled(): boolean {
    const raw = String(process.env.DEBUG_MODE || '').trim().toLowerCase();
    return ['1', 'true', 'yes', 'on'].includes(raw);
  }

  private getHeader(req: Request, keys: string[]): string {
    for (const key of keys) {
      const value = req.headers[key.toLowerCase() as keyof typeof req.headers];
      if (Array.isArray(value) && value.length > 0) {
        return String(value[0]).trim();
      }
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }
    return '';
  }

  private cleanupReplayCache(): void {
    const now = Date.now();
    for (const [key, expiry] of this.replayCache.entries()) {
      if (expiry <= now) {
        this.replayCache.delete(key);
      }
    }
  }
}
