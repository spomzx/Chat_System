import { BadRequestException, Body, Controller, Post, Req, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { createHmac, timingSafeEqual } from 'crypto';
import { MessageService } from '../message/message.service';
import { EventsService } from '../events/events.service';

@Controller()
export class WebhookController {
  private readonly webhookSecret = process.env.WEBHOOK_SECRET || '';
  private readonly webhookToleranceSec = Number(process.env.WEBHOOK_TOLERANCE_SEC || 300);
  private readonly replayWindowMs = this.webhookToleranceSec * 1000;
  private readonly replayCache = new Map<string, number>();

  constructor(
    private readonly messageService: MessageService,
    private readonly events: EventsService,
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
async tiktok(@Req() req: Request, @Body() body: any) {
  this.verifyWebhookRequest(req, body);

  const conversationId =
    body?.conversation_id ?? body?.conversationId ?? 'unknown_conv';

  const channelMessageId =
    body?.message_id ?? body?.messageId ?? `in_${Date.now()}`;

  // ✅ 关键：content 只传真正内容，不要把整个 body 塞进去
  const content =
    body?.content ?? { text: body?.text ?? '' };

  const result = await this.messageService.ingestInbound({
    channel: 'TIKTOK_SHOP',
    storeId: body?.store_id ?? body?.storeId ?? 'unknown_store',
    countrySource: this.resolveCountrySource(body),
    conversationId,
    messageId: channelMessageId,
    content, // ✅ 改这里
  });

  this.events.emit({ type: 'message.new', conversationId: result.conversationId });
  return result;
}


  @Post('/webhook/shopify')
  async shopify(@Req() req: Request, @Body() body: any) {
    this.verifyWebhookRequest(req, body);

    const conversationId = 
      body?.conversation_id ?? body?.conversationId ?? body?.id ?? 'unknown_conv';

    const channelMessageId = 
      body?.message_id ?? body?.id ?? `in_${Date.now()}`;

    const result = await this.messageService.ingestInbound({
      channel: 'SHOPIFY',
      storeId: body?.store_id ?? body?.shop_id ?? 'unknown_store',
      countrySource: this.resolveCountrySource(body),
      conversationId: conversationId,
      messageId: channelMessageId,
      content: body,
    });

    // ✅ 推送实时事件
    this.events.emit({ type: 'message.new', conversationId: result.conversationId });

    return result;
  }

  private verifyWebhookRequest(req: Request, body: any): void {
    if (!this.webhookSecret) {
      throw new ServiceUnavailableException('WEBHOOK_SECRET is required');
    }

    const signature = this.getHeader(req, ['x-webhook-signature', 'x-signature', 'x-tiktok-signature', 'x-shopify-signature']);
    const timestampRaw = this.getHeader(req, ['x-webhook-timestamp', 'x-timestamp']);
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

    const normalizedSignature = signature.startsWith('sha256=') ? signature.substring(7) : signature;
    const payload = `${timestamp}.${JSON.stringify(body ?? {})}`;
    const expected = createHmac('sha256', this.webhookSecret).update(payload).digest('hex');

    const expectedBuffer = Buffer.from(expected, 'hex');
    const receivedBuffer = Buffer.from(normalizedSignature, 'hex');
    const signatureValid = expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer);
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
