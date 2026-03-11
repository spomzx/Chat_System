// src/modules/message/message.service.ts
import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConversationService } from '../conversation/conversation.service';
import { ChannelAdapterManager } from './channel.adapter.manager';
import { MessageTemplateService } from './template/message.template.service';
import { EventsService } from '../events/events.service';
import { AutoReplyService } from './auto-reply.service';
import { Message, MessageStatus, MessageType } from './message.entity';
import { LogsService } from '../logs/logs.service';
import { Configuration } from '../../config/configuration';
import { DebugService } from '../../common/debug/debug.service';
import { RuleEngineService } from './rule-engine.service';
import { AiFallbackService } from './ai-fallback.service';
import {
  AGENT_RESPONDER,
} from '../../core/contracts/agent-responder.port';
import type { AgentResponderPort } from '../../core/contracts/agent-responder.port';

// 不要 import 不存在的 event-bus，避免 TS2307。
// SSE 刷新一般由 ConversationService append/patch 触发；你们若有事件总线再另行接入。

function nowIso() {
  return new Date().toISOString();
}
function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
}
function safeErrorToString(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error);
}

@Injectable()
export class MessageService {
  private readonly autoReplyEnabled: boolean;
  private readonly autoReplyDelayMs: number;
  private readonly autoReplyDefaultText: string;

  constructor(
    private readonly conversationService: ConversationService,
    private readonly channelAdapterManager: ChannelAdapterManager,
    private readonly templateService: MessageTemplateService,
    private readonly eventsService: EventsService,
    private readonly autoReplyService: AutoReplyService,
    private readonly logsService: LogsService,
    private readonly configService: ConfigService<Configuration>,
    private readonly debugService: DebugService,
    private readonly ruleEngineService: RuleEngineService,
    private readonly aiFallbackService: AiFallbackService,
    @InjectRepository(Message) private messageRepository: Repository<Message>,
    @Optional()
    @Inject(AGENT_RESPONDER)
    private readonly agentResponder?: AgentResponderPort,
  ) {
    this.autoReplyEnabled = this.configService.get<boolean>(
      'AUTO_REPLY_ENABLED',
      false,
    );
    this.autoReplyDelayMs = this.configService.get<number>(
      'AUTO_REPLY_DELAY_MS',
      0,
    );
    this.autoReplyDefaultText = this.configService.get<string>(
      'AUTO_REPLY_DEFAULT_TEXT',
      '您好，已收到您的消息，我们会尽快回复您。',
    );
  }

  /**
   * Webhook 入站（给 webhook.controller.ts 调用）
   * webhook 里调用：messageService.ingestInbound(...)
   */
  async ingestInbound(input: {
    storeId: string;
    countrySource?: string;
    conversationId: string;
    externalMessageId?: string;
    customerId?: string;
    customerDisplayName?: string;
    language?: string;
    content: { text?: string; language?: string; [k: string]: unknown };
    rawPayload?: Record<string, unknown>;
    channel?: string;
  }) {
    const storeId = String(input.storeId || '').trim();
    const conversationId = String(input.conversationId || '').trim();
    const externalMessageId = String(input.externalMessageId || '').trim();
    const messageId = String(externalMessageId || uid('in')).trim() || uid('in');
    const text = String(input.content?.text || '').trim();
    const channel = String(input.channel || 'TIKTOK_SHOP');
    const countrySource = String(input.countrySource || '').trim();
    const language = String(input.language || input.content?.language || '').trim();
    const customerId = String(input.customerId || '').trim();
    const customerDisplayName = String(input.customerDisplayName || '').trim();

    const msg = {
      id: messageId,
      role: 'user' as const,
      type: 'IN' as MessageType,
      direction: 'IN',
      senderRole: 'user',
      text,
      ts: Date.now(),
      createdAt: nowIso(),
      channel,
      storeId,
      customerId: customerId || undefined,
      customerDisplayName: customerDisplayName || undefined,
      language: language || undefined,
      externalMessageId: externalMessageId || undefined,
      status: MessageStatus.DELIVERED,
      receivedAt: new Date(),
      rawPayload: input.rawPayload,
      countrySource,
      payload: input.content,
    };

    this.debugService.log({
      stage: 'message_normalized',
      conversationId,
      messageId,
      input: input.content,
      decision: { channel, storeId },
      output: { text, channel, storeId, externalMessageId: externalMessageId || null },
    });

    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'INBOUND_MESSAGE',
      step: 'RECEIVED',
      conversationId,
      flowId: conversationId,
      path: '/webhook',
      method: 'POST',
      message: '接收到用户来信',
      detail: {
        storeId,
        countrySource: countrySource || undefined,
        channel,
        messageId,
        textPreview: text.slice(0, 120),
      },
    });

    // 入站消息：incUnread = true
    await this.conversationService.appendMessage(conversationId, msg, true);

    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'INBOUND_MESSAGE',
      step: 'PERSISTED',
      conversationId,
      flowId: conversationId,
      message: '用户来信已入库',
      detail: { messageId },
    });

    const ruleResult = await this.ruleEngineService.evaluate({
      conversationId,
      messageId,
      channel,
      language,
      text,
    });

    if (ruleResult.matched && ruleResult.rule?.actionType === 'template') {
      const templateId = String(ruleResult.rule.templateId || '').trim();
      if (!templateId) {
        this.debugService.log({
          stage: 'rule_invalid_template',
          conversationId,
          messageId,
          input: { ruleId: ruleResult.rule.id },
          decision: { fallbackToAi: true },
          output: { reason: 'missing_template_id' },
        });
      } else {
      let suggestedReply = '';
      let variables: string[] = [];
      let missingVariables: string[] = [];
      variables = await this.templateService.getTemplateVariables(templateId);
      const context = this.buildTemplateContext();
      missingVariables = variables.filter(
        (item) => context[item] === undefined || context[item] === null,
      );
      suggestedReply = await this.templateService.renderTemplate(
        templateId,
        context,
      );
      this.debugService.log({
        stage: 'template_selected',
        conversationId,
        messageId,
        input: { templateId },
        decision: { ok: true },
        output: { rendered: suggestedReply, variables, missingVariables },
      });

      return {
        ok: true,
        conversationId,
        messageId,
        suggestedReply: {
          matched: true,
          ruleId: ruleResult.rule.id,
          actionType: ruleResult.rule.actionType,
          templateId,
          suggestedReply: suggestedReply || null,
          variables,
          missingVariables,
        },
      };
      }
    }

    const aiResult = await this.aiFallbackService.generateSuggestedReply({
      channel,
      language: language || undefined,
      text,
      conversationId,
      customerId: customerId || undefined,
    });

    return {
      ok: true,
      conversationId,
      messageId,
      suggestedReply: {
        matched: false,
        fallback: 'ai',
        suggestedReply: aiResult.suggestedReply,
        confidence: aiResult.confidence,
        shouldHandoff: aiResult.shouldHandoff,
        source: aiResult.source,
        variables: [],
        missingVariables: [],
      },
    };
  }

  private buildTemplateContext(): Record<string, unknown> {
    // TODO: populate from business context (order/customer) when available.
    return {};
  }

  /**
   * 出站：自动重试 1 次；仍失败 -> FAILED（人工重试）
   */
  async sendOutbound(input: {
    conversationId: string;
    text: string;
    storeId: string;
    channel?: string;
  }) {
    const conversationId = String(input.conversationId || '').trim();
    const text = String(input.text || '').trim();
    let storeId = String(input.storeId || '').trim();
    let channel = String(input.channel || 'TIKTOK_SHOP');
    let customerId = '';
    let language = '';

    if (!storeId || !channel || storeId === 'default') {
      const conv = await this.conversationService.getConversationById(conversationId);
      storeId = storeId || String(conv?.storeId || '').trim();
      channel = channel || String(conv?.channel || 'TIKTOK_SHOP');
      customerId = String((conv as any)?.customerId || '').trim();
      language = String((conv as any)?.language || '').trim();
    }

    if (!conversationId || !storeId || !text) {
      return { ok: false, reason: 'missing conversationId/storeId/text' };
    }

    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'OUTBOUND_MESSAGE',
      step: 'REQUESTED',
      conversationId,
      flowId: conversationId,
      path: `/message/${conversationId}/send`,
      method: 'POST',
      message: '客服发消息请求',
      detail: { storeId, channel, textPreview: text.slice(0, 120) },
    });

    const outId = uid('out');
    const out = {
      id: outId,
      role: 'agent' as const,
      type: 'OUT' as MessageType,
      direction: 'OUT',
      senderRole: 'agent',
      text,
      ts: Date.now(),
      createdAt: nowIso(),
      channel: channel,
      storeId,
      customerId: customerId || undefined,
      language: language || undefined,
      status: 'PENDING' as MessageStatus,
      statusUpdatedAt: nowIso(),
    };

    // 出站消息：incUnread = false
    await this.conversationService.appendMessage(conversationId, out, false);

    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'OUTBOUND_MESSAGE',
      step: 'QUEUED',
      conversationId,
      flowId: conversationId,
      message: '消息已入队等待发送',
      detail: { messageId: outId },
    });

    // try send (with 1 retry)
    this.debugService.log({
      stage: 'outbound_send_attempt',
      conversationId,
      messageId: outId,
      input: { channel, storeId, customerId: customerId || null },
      decision: { attempt: 1 },
      output: null,
    });
    const first = await this.trySendOnce({
      storeId,
      conversationId,
      text,
      channel,
      customerId: customerId || undefined,
    });
    if (first.ok) {
      this.debugService.log({
        stage: 'outbound_send_result',
        conversationId,
        messageId: outId,
        input: { channel, storeId, customerId: customerId || null },
        decision: { ok: true, retried: false },
        output: { externalMessageId: first.externalMessageId || null },
      });
      await this.patchLocal(conversationId, outId, {
        status: 'delivered' as MessageStatus,
        statusUpdatedAt: nowIso(),
        externalMessageId: first.externalMessageId,
        sentAt: new Date(),
        payload: undefined,
      });
      await this.logsService.logUserUsageStep({
        actorType: 'USER',
        action: 'OUTBOUND_MESSAGE',
        step: 'DELIVERED',
        conversationId,
        flowId: conversationId,
        message: '消息发送成功',
        detail: {
          messageId: outId,
          externalMessageId: first.externalMessageId || null,
          retried: false,
        },
      });
      return {
        ok: true,
        conversationId,
        messageId: outId,
        externalMessageId: first.externalMessageId,
      };
    }

    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'OUTBOUND_MESSAGE',
      step: 'FIRST_SEND_FAILED',
      conversationId,
      flowId: conversationId,
      message: '首次发送失败，准备重试',
      detail: { messageId: outId, error: safeErrorToString(first.error) },
    });

    // retry once
    await this.sleep(600);
    this.debugService.log({
      stage: 'outbound_send_attempt',
      conversationId,
      messageId: outId,
      input: { channel, storeId, customerId: customerId || null },
      decision: { attempt: 2 },
      output: null,
    });
    const second = await this.trySendOnce({
      storeId,
      conversationId,
      text,
      channel,
      customerId: customerId || undefined,
    });
    if (second.ok) {
      this.debugService.log({
        stage: 'outbound_send_result',
        conversationId,
        messageId: outId,
        input: { channel, storeId, customerId: customerId || null },
        decision: { ok: true, retried: true },
        output: { externalMessageId: second.externalMessageId || null },
      });
      await this.patchLocal(conversationId, outId, {
        status: 'delivered' as MessageStatus,
        statusUpdatedAt: nowIso(),
        externalMessageId: second.externalMessageId,
        sentAt: new Date(),
        payload: { warn: 'auto-retried-once' },
      });
      await this.logsService.logUserUsageStep({
        actorType: 'USER',
        action: 'OUTBOUND_MESSAGE',
        step: 'DELIVERED',
        conversationId,
        flowId: conversationId,
        message: '重试后发送成功',
        detail: {
          messageId: outId,
          externalMessageId: second.externalMessageId || null,
          retried: true,
        },
      });
      return {
        ok: true,
        conversationId,
        messageId: outId,
        externalMessageId: second.externalMessageId,
        retried: true,
      };
    }

    // final failed
    this.debugService.log({
      stage: 'outbound_send_result',
      conversationId,
      messageId: outId,
      input: { channel, storeId, customerId: customerId || null },
      decision: { ok: false, retried: true },
      output: { error: safeErrorToString(second.error || first.error || '') },
    });

    await this.patchLocal(conversationId, outId, {
      status: 'failed' as MessageStatus,
      statusUpdatedAt: nowIso(),
      errorMessage: safeErrorToString(second.error || first.error || ''),
      payload: {
        error: safeErrorToString(second.error || first.error || 'send failed'),
      },
    });
    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'OUTBOUND_MESSAGE',
      step: 'FAILED',
      conversationId,
      flowId: conversationId,
      message: '消息发送失败',
      detail: {
        messageId: outId,
        error: safeErrorToString(second.error || first.error || ''),
      },
    });
    return {
      ok: false,
      conversationId,
      messageId: outId,
      reason: 'send_failed',
      error: safeErrorToString(second.error || first.error || ''),
    };
  }

  /**
   * 人工重试：只允许重试 FAILED 的 OUT 消息
   */
  async retryOutbound(input: { conversationId: string; messageId: string }) {
    const conversationId = String(input.conversationId || '').trim();
    const messageId = String(input.messageId || '').trim();

    if (!conversationId || !messageId)
      return { ok: false, reason: 'missing conversationId/messageId' };

    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'OUTBOUND_RETRY',
      step: 'REQUESTED',
      conversationId,
      flowId: conversationId,
      path: `/message/${conversationId}/${messageId}/retry`,
      method: 'POST',
      message: '人工重试请求',
      detail: { messageId },
    });

    const message = await this.messageRepository.findOne({
      where: { id: messageId, conversationId },
    });
    if (!message) return { ok: false, reason: 'not_found' };

    if (message.type !== 'OUT') return { ok: false, reason: 'not_outbound' };
    if (message.status !== 'FAILED') return { ok: false, reason: 'not_failed' };

    await this.patchLocal(conversationId, messageId, {
      status: MessageStatus.PENDING,
      statusUpdatedAt: nowIso(),
      payload: { retry: 'manual' },
    });

    const storeId = 'default'; // 这里简化处理，实际项目中可能需要从数据库中获取
    const text = message.text;
    const channel = message.channel;

    const r = await this.trySendOnce({
      storeId,
      conversationId,
      text,
      channel,
    });
    if (r.ok) {
      await this.patchLocal(conversationId, messageId, {
        status: MessageStatus.DELIVERED,
        statusUpdatedAt: nowIso(),
        externalMessageId: r.externalMessageId,
      });
      await this.logsService.logUserUsageStep({
        actorType: 'USER',
        action: 'OUTBOUND_RETRY',
        step: 'DELIVERED',
        conversationId,
        flowId: conversationId,
        message: '人工重试发送成功',
        detail: { messageId, externalMessageId: r.externalMessageId || null },
      });
      return {
        ok: true,
        conversationId,
        messageId,
        externalMessageId: r.externalMessageId,
      };
    }

    await this.patchLocal(conversationId, messageId, {
      status: MessageStatus.FAILED,
      statusUpdatedAt: nowIso(),
      payload: { error: safeErrorToString(r.error || 'send failed') },
    });
    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'OUTBOUND_RETRY',
      step: 'FAILED',
      conversationId,
      flowId: conversationId,
      message: '人工重试仍失败',
      detail: { messageId, error: safeErrorToString(r.error || '') },
    });
    return {
      ok: false,
      conversationId,
      messageId,
      reason: 'send_failed',
      error: safeErrorToString(r.error || ''),
    };
  }

  /**
   * 使用模板发送消息
   */
  async sendOutboundWithTemplate(input: {
    conversationId: string;
    templateId: string;
    variables: Record<string, unknown>;
    storeId: string;
    channel?: string;
  }) {
    const conversationId = String(input.conversationId || '').trim();
    const templateId = String(input.templateId || '').trim();
    const storeId = String(input.storeId || '').trim();
    const channel = String(input.channel || 'TIKTOK_SHOP');

    if (!conversationId || !templateId || !storeId) {
      return { ok: false, reason: 'missing conversationId/templateId/storeId' };
    }

    try {
      // 渲染模板
      const text = await this.templateService.renderTemplate(
        templateId,
        input.variables,
      );

      this.debugService.log({
        stage: 'template matched',
        conversationId,
        messageId: null,
        input: { templateId, variables: input.variables },
        decision: { rendered: Boolean(text) },
        output: { text },
      });

      // 调用现有的发送方法
      return this.sendOutbound({
        conversationId,
        text,
        storeId,
        channel,
      });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      return { ok: false, reason: 'template_error', error };
    }
  }

  // ---------------- private helpers ----------------

  private async trySendOnce(input: {
    storeId: string;
    conversationId: string;
    text: string;
    channel: string;
    customerId?: string;
  }): Promise<{ ok: boolean; externalMessageId?: string; error?: unknown }> {
    try {
      const adapter = this.channelAdapterManager.getAdapter(input.channel);
      if (!adapter) {
        return {
          ok: false,
          error: `adapter_not_found_for_channel: ${input.channel}`,
        };
      }

      const resp = await adapter.sendMessage({
        storeId: input.storeId,
        conversationId: input.conversationId,
        text: input.text,
        customerId: input.customerId,
      });

      if (resp && resp.ok)
        return { ok: true, externalMessageId: resp.externalMessageId };
      return { ok: false, error: resp?.error || 'adapter_not_ok' };
    } catch (e) {
      return { ok: false, error: safeErrorToString(e) };
    }
  }

  private async patchLocal(
    conversationId: string,
    messageId: string,
    patch: Record<string, unknown>,
  ) {
    const message = await this.messageRepository.findOne({
      where: { id: messageId, conversationId },
    });
    if (!message) return;

    if (patch.status && typeof patch.status === 'string') {
      message.status = patch.status as MessageStatus;
    }

    if (patch.externalMessageId && typeof patch.externalMessageId === 'string') {
      message.externalMessageId = patch.externalMessageId as string;
    }

    if (patch.errorMessage && typeof patch.errorMessage === 'string') {
      message.errorMessage = patch.errorMessage as string;
    }

    if (patch.sentAt instanceof Date) {
      message.sentAt = patch.sentAt as Date;
    }

    await this.messageRepository.save(message);

    // 触发消息更新事件，通知前端更新
    this.eventsService.emit({
      type: 'message.updated',
      conversationId,
      messageId,
    });
  }

  private sleep(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }

  private async buildAutoReplyText(inputText: string): Promise<string> {
    if (!this.autoReplyEnabled) {
      return '';
    }

    const text = String(inputText || '').trim();
    if (!text) {
      return this.autoReplyDefaultText;
    }

    try {
      const result = await this.autoReplyService.testMatch({ text });
      this.debugService.log({
        stage: 'rule engine result',
        conversationId: null,
        messageId: null,
        input: { text },
        decision: { matched: result.matched },
        output: { replyText: result.replyText || null },
      });
      if (result.matched && result.replyText) {
        await this.logsService.logUserUsageStep({
          actorType: 'SYSTEM',
          action: 'RULE_AUTO_REPLY',
          step: 'MATCHED',
          message: '命中自动回复规则',
          detail: { textPreview: text.slice(0, 120) },
        });
        return result.replyText;
      }
    } catch (err) {
      console.error('AutoReply service error:', err);
    }

    await this.logsService.logUserUsageStep({
      actorType: 'SYSTEM',
      action: 'RULE_AUTO_REPLY',
      step: 'FALLBACK_DEFAULT',
      message: '未命中规则，使用默认自动回复',
      detail: { textPreview: text.slice(0, 120) },
    });

    return this.autoReplyDefaultText;
  }

  private async buildAutoAgentReplyText(input: {
    conversationId: string;
    storeId: string;
    channel: string;
    text: string;
  }): Promise<string> {
    if (!this.agentResponder?.isEnabled()) {
      return '';
    }

    try {
      const conversation = await this.conversationService.getConversationById(
        input.conversationId,
      );
      if (conversation?.lock?.claimedBy) {
        return '';
      }

      return await this.agentResponder.generateReply(input);
    } catch {
      return '';
    }
  }

  private async appendAutoReply(input: {
    conversationId: string;
    storeId: string;
    channel: string;
    text: string;
    actorType: 'AGENT' | 'SYSTEM';
    action: string;
  }): Promise<string> {
    if (this.autoReplyDelayMs > 0) {
      await this.sleep(this.autoReplyDelayMs);
    }

    const autoReplyMessageId = uid('auto');
    const autoMessage = {
      id: autoReplyMessageId,
      role: 'agent' as const,
      type: 'OUT' as MessageType,
      text: input.text,
      ts: Date.now(),
      createdAt: nowIso(),
      channel: input.channel,
      storeId: input.storeId,
      status: 'delivered' as MessageStatus,
      statusUpdatedAt: nowIso(),
      payload: { autoReply: true },
    };

    await this.conversationService.appendMessage(
      input.conversationId,
      autoMessage,
      false,
    );
    await this.logsService.logUserUsageStep({
      actorType: input.actorType,
      action: input.action,
      step: 'APPENDED',
      conversationId: input.conversationId,
      flowId: input.conversationId,
      message: '自动回复已落库',
      detail: {
        messageId: autoReplyMessageId,
        textPreview: input.text.slice(0, 120),
      },
    });
    return autoReplyMessageId;
  }
}
