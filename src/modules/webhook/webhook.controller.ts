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
import { EventsService } from '../events/events.service';
import { DebugService } from '../../common/debug/debug.service';
import { UnifiedMessageFlowService } from '../chat-domain/services/unified-message-flow.service';
import { TikTokWebhookAdapter } from './adapters/tiktok-webhook.adapter';
import { ShopifyWebhookAdapter } from './adapters/shopify-webhook.adapter';
import type {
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
    private readonly unifiedMessageFlowService: UnifiedMessageFlowService,
    private readonly tiktokWebhookAdapter: TikTokWebhookAdapter,
    private readonly shopifyWebhookAdapter: ShopifyWebhookAdapter,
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

  @Post('/webhook/tiktok')
  async tiktok(@Req() req: Request, @Body() body: TikTokWebhookPayload) {
    return this.handleTikTokInbound(req, body);
  }

  @Post('/webhook/tiktok/message')
  async tiktokMessage(@Req() req: Request, @Body() body: TikTokWebhookPayload) {
    return this.handleTikTokInbound(req, body);
  }

  @Post('/tiktok')
  async tiktokAlias(@Req() req: Request, @Body() body: TikTokWebhookPayload) {
    return this.handleTikTokInbound(req, body);
  }

  @Post('/tiktok/message')
  async tiktokMessageAlias(@Req() req: Request, @Body() body: TikTokWebhookPayload) {
    return this.handleTikTokInbound(req, body);
  }

  private async handleTikTokInbound(
    req: Request,
    body: TikTokWebhookPayload,
  ) {
    this.assertTikTokConfig();
    this.verifyTikTokWebhookRequest(req, body);
    const unifiedInbound = await this.tiktokWebhookAdapter.toUnifiedInboundMessage(body);

    this.debugService.log({
      stage: 'webhook_received',
      conversationId: unifiedInbound.externalConversationId,
      messageId: unifiedInbound.externalMessageId,
      input: {
        channel: 'tiktok',
        storeId: unifiedInbound.channelAccountId,
      },
      decision: { verified: true },
      output: null,
    });

    const result = await this.unifiedMessageFlowService.handleInboundMessage({
      ...unifiedInbound,
      metadata: {
        ...(unifiedInbound.metadata || {}),
        countrySource: this.resolveCountrySource(body),
      },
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
    const unifiedInbound = this.shopifyWebhookAdapter.toUnifiedInboundMessage(body);

    this.debugService.log({
      stage: 'webhook_received',
      conversationId: unifiedInbound.externalConversationId,
      messageId: unifiedInbound.externalMessageId,
      input: {
        channel: unifiedInbound.channelType,
        storeId: unifiedInbound.channelAccountId,
      },
      decision: { verified: true },
      output: null,
    });

    const result = await this.unifiedMessageFlowService.handleInboundMessage({
      ...unifiedInbound,
      metadata: {
        ...(unifiedInbound.metadata || {}),
        countrySource: this.resolveCountrySource(body),
      },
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
    const unifiedInbound = await this.tiktokWebhookAdapter.toUnifiedInboundMessage(testBody);
    this.debugService.log({
      stage: 'webhook_received',
      conversationId: unifiedInbound.externalConversationId,
      messageId: unifiedInbound.externalMessageId,
      input: {
        channel: 'tiktok',
        storeId: unifiedInbound.channelAccountId,
        test: true,
      },
      decision: { verified: false },
      output: null,
    });

    const result = await this.unifiedMessageFlowService.handleInboundMessage({
      ...unifiedInbound,
      metadata: {
        ...(unifiedInbound.metadata || {}),
        countrySource: this.resolveCountrySource(body),
      },
    });

    this.events.emit({
      type: 'message.new',
      conversationId: result.conversationId,
    });

    return {
      conversationId: result.conversationId,
      messageId: result.messageId,
      normalizedMessage: {
        conversationId: unifiedInbound.externalConversationId,
        externalMessageId: unifiedInbound.externalMessageId,
        storeId: unifiedInbound.channelAccountId,
        customerId: unifiedInbound.externalCustomerId || null,
        customerDisplayName: unifiedInbound.senderName || null,
        language: unifiedInbound.detectedLanguage || null,
        text: unifiedInbound.content,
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
