// src/modules/message/message.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConversationService } from '../conversation/conversation.service';
import { ChannelAdapterManager } from './channel.adapter.manager';
import { MessageTemplateService } from './template/message.template.service';
import { EventsService } from '../events/events.service';
import { AutoReplyService } from './auto-reply.service';
import { AgentService } from '../agent/agent.service';
import { Message, MessageStatus, MessageType } from './message.entity';
import { LogsService } from '../logs/logs.service';

// 不要 import 不存在的 event-bus，避免 TS2307。
// SSE 刷新一般由 ConversationService append/patch 触发；你们若有事件总线再另行接入。

function nowIso() {
  return new Date().toISOString();
}
function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
}

@Injectable()
export class MessageService {
  private readonly autoReplyEnabled = ['1', 'true', 'yes', 'on'].includes(
    String(process.env.AUTO_REPLY_ENABLED || 'false').trim().toLowerCase(),
  );
  private readonly autoReplyDelayMs = Math.max(0, Number(process.env.AUTO_REPLY_DELAY_MS || 0));
  private readonly autoReplyDefaultText = String(
    process.env.AUTO_REPLY_DEFAULT_TEXT || '您好，已收到您的消息，我们会尽快回复您。',
  ).trim();

  constructor(
    private readonly conversationService: ConversationService,
    private readonly channelAdapterManager: ChannelAdapterManager,
    private readonly templateService: MessageTemplateService,
    private readonly eventsService: EventsService,
    private readonly autoReplyService: AutoReplyService,
    private readonly agentService: AgentService,
    private readonly logsService: LogsService,
    @InjectRepository(Message) private messageRepository: Repository<Message>
  ) {}

  /**
   * Webhook 入站（给 webhook.controller.ts 调用）
   * webhook 里调用：messageService.ingestInbound(...)
   */
  async ingestInbound(input: {
    storeId: string;
    countrySource?: string;
    conversationId: string;
    messageId?: string;
    content: { text?: string; [k: string]: any };
    channel?: string;
  }) {
    const storeId = String(input.storeId || '').trim();
    const conversationId = String(input.conversationId || '').trim();
    const messageId = String(input.messageId || uid('in')).trim() || uid('in');
    const text = String(input.content?.text || '').trim();
    const channel = String(input.channel || 'TIKTOK_SHOP');
    const countrySource = String(input.countrySource || '').trim();

    const msg: any = {
      id: messageId,
      role: 'user' as any,
      type: 'IN' as MessageType,
      text,
      ts: Date.now(),
      createdAt: nowIso(),
      channel,
      storeId,
      countrySource,
      payload: input.content,
    };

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
    await this.conversationService.appendMessage(conversationId, msg as any, true);

    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'INBOUND_MESSAGE',
      step: 'PERSISTED',
      conversationId,
      flowId: conversationId,
      message: '用户来信已入库',
      detail: { messageId },
    });

    const autoAgentReplyText = await this.buildAutoAgentReplyText({
      conversationId,
      storeId,
      channel,
      text,
    });

    const autoReplyText = autoAgentReplyText || (await this.buildAutoReplyText(text));
    let autoReplyMessageId: string | undefined;
    if (autoReplyText) {
      await this.logsService.logUserUsageStep({
        actorType: autoAgentReplyText ? 'AGENT' : 'SYSTEM',
        action: autoAgentReplyText ? 'AGENT_AUTO_REPLY' : 'RULE_AUTO_REPLY',
        step: 'READY',
        conversationId,
        flowId: conversationId,
        message: autoAgentReplyText ? '智能体回复已生成' : '规则回复已生成',
        detail: { textPreview: autoReplyText.slice(0, 120) },
      });

      autoReplyMessageId = await this.appendAutoReply({
        conversationId,
        storeId,
        channel,
        text: autoReplyText,
        actorType: autoAgentReplyText ? 'AGENT' : 'SYSTEM',
        action: autoAgentReplyText ? 'AGENT_AUTO_REPLY' : 'RULE_AUTO_REPLY',
      });
    }

    return { ok: true, conversationId, messageId, autoReplyMessageId };
  }

  /**
   * 出站：自动重试 1 次；仍失败 -> FAILED（人工重试）
   */
  async sendOutbound(input: { conversationId: string; text: string; storeId: string; channel?: string }) {
    const conversationId = String(input.conversationId || '').trim();
    const storeId = String(input.storeId || '').trim();
    const text = String(input.text || '').trim();
    const channel = String(input.channel || 'TIKTOK_SHOP');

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
    const out: any = {
      id: outId,
      role: 'agent' as any,
      type: 'OUT' as MessageType,
      text,
      ts: Date.now(),
      createdAt: nowIso(),
      channel: channel,
      storeId,
      status: 'PENDING' as MessageStatus,
      statusUpdatedAt: nowIso(),
    };

    // 出站消息：incUnread = false
    await this.conversationService.appendMessage(conversationId, out as any, false);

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
    const first = await this.trySendOnce({ storeId, conversationId, text, channel });
    if (first.ok) {
      await this.patchLocal(conversationId, outId, {
        status: 'delivered' as MessageStatus,
        statusUpdatedAt: nowIso(),
        externalMessageId: first.externalMessageId,
        payload: undefined,
      });
      await this.logsService.logUserUsageStep({
        actorType: 'USER',
        action: 'OUTBOUND_MESSAGE',
        step: 'DELIVERED',
        conversationId,
        flowId: conversationId,
        message: '消息发送成功',
        detail: { messageId: outId, externalMessageId: first.externalMessageId || null, retried: false },
      });
      return { ok: true, conversationId, messageId: outId, externalMessageId: first.externalMessageId };
    }

    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'OUTBOUND_MESSAGE',
      step: 'FIRST_SEND_FAILED',
      conversationId,
      flowId: conversationId,
      message: '首次发送失败，准备重试',
      detail: { messageId: outId, error: String(first.error || '') },
    });

    // retry once
    await this.sleep(600);
    const second = await this.trySendOnce({ storeId, conversationId, text, channel });
    if (second.ok) {
      await this.patchLocal(conversationId, outId, {
        status: 'delivered' as MessageStatus,
        statusUpdatedAt: nowIso(),
        externalMessageId: second.externalMessageId,
        payload: { warn: 'auto-retried-once' },
      });
      await this.logsService.logUserUsageStep({
        actorType: 'USER',
        action: 'OUTBOUND_MESSAGE',
        step: 'DELIVERED',
        conversationId,
        flowId: conversationId,
        message: '重试后发送成功',
        detail: { messageId: outId, externalMessageId: second.externalMessageId || null, retried: true },
      });
      return { ok: true, conversationId, messageId: outId, externalMessageId: second.externalMessageId, retried: true };
    }

    // final failed
    await this.patchLocal(conversationId, outId, {
      status: 'failed' as MessageStatus,
      statusUpdatedAt: nowIso(),
      payload: { error: String(second.error || first.error || 'send failed') },
    });
    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'OUTBOUND_MESSAGE',
      step: 'FAILED',
      conversationId,
      flowId: conversationId,
      message: '消息发送失败',
      detail: { messageId: outId, error: String(second.error || first.error || '') },
    });
    return {
      ok: false,
      conversationId,
      messageId: outId,
      reason: 'send_failed',
      error: String(second.error || first.error || ''),
    };
  }

  /**
   * 人工重试：只允许重试 FAILED 的 OUT 消息
   */
  async retryOutbound(input: { conversationId: string; messageId: string }) {
    const conversationId = String(input.conversationId || '').trim();
    const messageId = String(input.messageId || '').trim();

    if (!conversationId || !messageId) return { ok: false, reason: 'missing conversationId/messageId' };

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

    const message = await this.messageRepository.findOne({ where: { id: messageId, conversationId } });
    if (!message) return { ok: false, reason: 'not_found' };

    if (message.type !== MessageType.OUT) return { ok: false, reason: 'not_outbound' };
    if (message.status !== MessageStatus.FAILED) return { ok: false, reason: 'not_failed' };

    await this.patchLocal(conversationId, messageId, {
      status: MessageStatus.PENDING,
      statusUpdatedAt: nowIso(),
      payload: { retry: 'manual' },
    });

    const storeId = 'default'; // 这里简化处理，实际项目中可能需要从数据库中获取
    const text = message.text;
    const channel = message.channel;

    const r = await this.trySendOnce({ storeId, conversationId, text, channel });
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
      return { ok: true, conversationId, messageId, externalMessageId: r.externalMessageId };
    }

    await this.patchLocal(conversationId, messageId, {
      status: MessageStatus.FAILED,
      statusUpdatedAt: nowIso(),
      payload: { error: String(r.error || 'send failed') },
    });
    await this.logsService.logUserUsageStep({
      actorType: 'USER',
      action: 'OUTBOUND_RETRY',
      step: 'FAILED',
      conversationId,
      flowId: conversationId,
      message: '人工重试仍失败',
      detail: { messageId, error: String(r.error || '') },
    });
    return { ok: false, conversationId, messageId, reason: 'send_failed', error: String(r.error || '') };
  }

  /**
   * 使用模板发送消息
   */
  async sendOutboundWithTemplate(input: {
    conversationId: string;
    templateId: string;
    variables: Record<string, any>;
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
      const text = this.templateService.renderTemplate(templateId, input.variables);

      // 调用现有的发送方法
      return this.sendOutbound({
        conversationId,
        text,
        storeId,
        channel,
      });
    } catch (e: any) {
      return { ok: false, reason: 'template_error', error: e?.message || e };
    }
  }

  // ---------------- private helpers ----------------

  private async trySendOnce(input: { storeId: string; conversationId: string; text: string; channel: string }): Promise<{ ok: boolean; externalMessageId?: string; error?: any }> {
    try {
      const adapter = this.channelAdapterManager.getAdapter(input.channel);
      if (!adapter) {
        return { ok: false, error: `adapter_not_found_for_channel: ${input.channel}` };
      }

      const resp = await adapter.sendMessage({
        storeId: input.storeId,
        conversationId: input.conversationId,
        text: input.text,
      });

      if (resp && resp.ok) return { ok: true, externalMessageId: resp.externalMessageId };
      return { ok: false, error: resp?.error || 'adapter_not_ok' };
    } catch (e: any) {
      return { ok: false, error: e?.message || e };
    }
  }

  private async patchLocal(conversationId: string, messageId: string, patch: Record<string, any>) {
    const message = await this.messageRepository.findOne({ where: { id: messageId, conversationId } });
    if (!message) return;

    if (patch.status) {
      message.status = patch.status;
    }
    
    await this.messageRepository.save(message);
    
    // 触发消息更新事件，通知前端更新
    this.eventsService.emit({ type: 'message.updated', conversationId, messageId });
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
    if (!this.agentService.isAutoAgentEnabled()) {
      return '';
    }

    try {
      const conversation = await this.conversationService.getConversationById(input.conversationId);
      if (conversation?.lock?.claimedBy) {
        return '';
      }

      return await this.agentService.generateReply(input);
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
    const autoMessage: any = {
      id: autoReplyMessageId,
      role: 'agent' as any,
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

    await this.conversationService.appendMessage(input.conversationId, autoMessage as any, false);
    await this.logsService.logUserUsageStep({
      actorType: input.actorType,
      action: input.action,
      step: 'APPENDED',
      conversationId: input.conversationId,
      flowId: input.conversationId,
      message: '自动回复已落库',
      detail: { messageId: autoReplyMessageId, textPreview: input.text.slice(0, 120) },
    });
    return autoReplyMessageId;
  }
}
