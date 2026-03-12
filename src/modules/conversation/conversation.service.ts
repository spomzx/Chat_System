import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventsService } from '../events/events.service';
import { Conversation } from './conversation.entity';
import { Message } from '../message/message.entity';
import { DebugService } from '../../common/debug/debug.service';

export type ChatRole = 'user' | 'agent' | 'system';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  ts: number;
  type?: 'IN' | 'OUT' | string;
  channel?: string;
  createdAt?: string;
  status?: 'PENDING' | 'SENT' | 'FAILED' | string;
  statusUpdatedAt?: string;
  externalMessageId?: string;
  storeId?: string;
  customerId?: string;
  customerDisplayName?: string;
  countrySource?: string;
  direction?: 'IN' | 'OUT' | string;
  senderRole?: 'user' | 'agent' | 'ai' | 'system' | string;
  language?: string;
  originalContent?: string;
  originalLanguage?: string;
  displayContentZh?: string;
  displayContentUserLang?: string;
  translatedTargetLanguage?: string;
  translationProvider?: string;
  translationStatus?: string;
  translationConfidence?: number;
  isTranslationChecked?: boolean;
  errorMessage?: string;
  rawPayload?: Record<string, any>;
  sentAt?: Date;
  receivedAt?: Date;
  payload?: Record<string, any>;
  meta?: Record<string, any>;
}

export interface ConversationLock {
  claimedBy?: string; // agentId
  claimedAt?: number; // ms
  touchedAt?: number; // ms (heartbeat)
}

@Injectable()
export class ConversationService implements OnModuleInit {
  private releaseTimeoutMs = 60000; // 60秒超时自动释放
  private cleanupInterval: NodeJS.Timeout;

  constructor(
    @InjectRepository(Conversation)
    private conversationRepository: Repository<Conversation>,
    @InjectRepository(Message) private messageRepository: Repository<Message>,
    private readonly eventsService: EventsService,
    private readonly debugService: DebugService,
  ) {}

  onModuleInit() {
    // 启动定期清理任务，检查并释放超时会话
    this.cleanupInterval = setInterval(() => {
      this.cleanupTimeoutConversations();
    }, 30000); // 每30秒检查一次
  }

  private async cleanupTimeoutConversations() {
    const now = Date.now();
    const timeoutThreshold = now - this.releaseTimeoutMs;

    // 这里简化处理，实际项目中可能需要更复杂的逻辑
    // 由于我们使用数据库，可能需要定期检查并更新超时的会话
  }

  private async ensureConversation(
    conversationId: string,
    storeId?: string,
    countrySource?: string,
    channel?: string,
    customerId?: string,
    customerDisplayName?: string,
    language?: string,
  ): Promise<Conversation> {
    const normalizedStoreId = String(storeId || '').trim();
    const normalizedCountrySource = String(countrySource || '').trim();
    const normalizedChannel = String(channel || '').trim();
    const normalizedCustomerId = String(customerId || '').trim();
    const normalizedCustomerDisplayName = String(customerDisplayName || '').trim();
    const normalizedLanguage = String(language || '').trim();
    let conversation = await this.conversationRepository.findOne({
      where: { id: conversationId },
    });
    if (conversation) {
      const currentStoreId = String(conversation.storeId || '').trim();
      const shouldPatchStoreId =
        !!normalizedStoreId &&
        normalizedStoreId !== 'unknown_store' &&
        (!currentStoreId ||
          currentStoreId === 'default' ||
          currentStoreId === 'unknown_store');

      if (shouldPatchStoreId) {
        conversation.storeId = normalizedStoreId;
      }

      const currentCountrySource = String(
        conversation.countrySource || '',
      ).trim();
      const shouldPatchCountrySource =
        !!normalizedCountrySource &&
        (!currentCountrySource || currentCountrySource === 'unknown');

      const currentChannel = String(conversation.channel || '').trim();
      const shouldPatchChannel =
        !!normalizedChannel && (!currentChannel || currentChannel === 'unknown');

      const currentCustomerId = String(conversation.customerId || '').trim();
      const shouldPatchCustomerId =
        !!normalizedCustomerId && !currentCustomerId;

      const currentCustomerDisplayName = String(
        conversation.customerDisplayName || '',
      ).trim();
      const shouldPatchCustomerDisplayName =
        !!normalizedCustomerDisplayName && !currentCustomerDisplayName;

      const currentLanguage = String(conversation.language || '').trim();
      const shouldPatchLanguage = !!normalizedLanguage && !currentLanguage;

      if (shouldPatchCountrySource) {
        conversation.countrySource = normalizedCountrySource;
      }

      if (shouldPatchChannel) {
        conversation.channel = normalizedChannel;
      }

      if (shouldPatchCustomerId) {
        conversation.customerId = normalizedCustomerId;
      }

      if (shouldPatchCustomerDisplayName) {
        conversation.customerDisplayName = normalizedCustomerDisplayName;
      }

      if (shouldPatchLanguage) {
        conversation.language = normalizedLanguage;
        if (!conversation.primaryLanguage) {
          conversation.primaryLanguage = normalizedLanguage;
        }
        if (!conversation.lastDetectedLanguage) {
          conversation.lastDetectedLanguage = normalizedLanguage;
        }
      }

      if (
        shouldPatchStoreId ||
        shouldPatchCountrySource ||
        shouldPatchChannel ||
        shouldPatchCustomerId ||
        shouldPatchCustomerDisplayName ||
        shouldPatchLanguage
      ) {
        conversation = await this.conversationRepository.save(conversation);
      }

      this.debugService.log({
        stage: 'conversation_resolved',
        conversationId: conversation.id,
        messageId: null,
        input: {
          storeId: normalizedStoreId || null,
          channel: normalizedChannel || null,
          customerId: normalizedCustomerId || null,
        },
        decision: { created: false },
        output: {
          storeId: conversation.storeId,
          channel: conversation.channel || null,
          customerId: conversation.customerId || null,
        },
      });
      return conversation;
    }

    conversation = this.conversationRepository.create({
      id: conversationId,
      storeId: normalizedStoreId || 'unknown_store',
      channel: normalizedChannel || undefined,
      customerId: normalizedCustomerId || undefined,
      customerDisplayName: normalizedCustomerDisplayName || undefined,
      language: normalizedLanguage || undefined,
      primaryLanguage: normalizedLanguage || undefined,
      lastDetectedLanguage: normalizedLanguage || undefined,
      status: 'open',
      priority: 0,
      countrySource: normalizedCountrySource || undefined,
      claimedBy: null,
      unreadCount: 0,
      lastReadMessageId: null,
    });
    const saved = await this.conversationRepository.save(conversation);
    this.debugService.log({
      stage: 'conversation_resolved',
      conversationId: saved.id,
      messageId: null,
      input: {
        storeId: saved.storeId,
        channel: saved.channel || null,
        customerId: saved.customerId || null,
        countrySource: saved.countrySource || null,
      },
      decision: { created: true },
      output: { id: saved.id },
    });
    return saved;
  }

  /**
   * ✅ 你已有：追加消息（固定 3 参，返回 messageId）
   */
  async appendMessage(
    conversationId: string,
    msg: ChatMessage,
    incUnread: boolean,
  ): Promise<string> {
    const conv = await this.ensureConversation(
      conversationId,
      msg?.storeId,
      msg?.countrySource,
      msg?.channel,
      msg?.customerId,
      msg?.customerDisplayName,
      msg?.language,
    );

    const message = this.messageRepository.create({
      id: msg.id,
      text: msg.text,
      type: msg.type as any,
      channel: msg.channel || 'unknown',
      storeId: msg.storeId || undefined,
      customerId: msg.customerId || undefined,
      direction: msg.direction || msg.type || undefined,
      senderRole: msg.senderRole || undefined,
      language: msg.language || undefined,
      originalContent: msg.originalContent || msg.text || undefined,
      originalLanguage: msg.originalLanguage || msg.language || undefined,
      displayContentZh: msg.displayContentZh || undefined,
      displayContentUserLang: msg.displayContentUserLang || undefined,
      translatedTargetLanguage: msg.translatedTargetLanguage || undefined,
      translationProvider: msg.translationProvider || undefined,
      translationStatus: msg.translationStatus || 'pending',
      translationConfidence: msg.translationConfidence ?? undefined,
      isTranslationChecked: msg.isTranslationChecked ?? false,
      status: (msg.status as any) || 'delivered',
      errorMessage: msg.errorMessage || undefined,
      externalMessageId: msg.externalMessageId || undefined,
      rawPayload: msg.rawPayload || msg.payload || undefined,
      sentAt: msg.sentAt || undefined,
      receivedAt: msg.receivedAt || undefined,
      conversationId: conversationId,
    });

    await this.messageRepository.save(message);

    if (incUnread) {
      conv.unreadCount += 1;
      await this.conversationRepository.save(conv);
    }

    conv.lastMessageText = msg.text || conv.lastMessageText;
    conv.lastMessageAt = new Date();
    if (!conv.channel && msg.channel) conv.channel = msg.channel;
    if (msg.storeId) conv.storeId = msg.storeId;
    if (!conv.customerId && msg.customerId) conv.customerId = msg.customerId;
    if (!conv.customerDisplayName && msg.customerDisplayName) {
      conv.customerDisplayName = msg.customerDisplayName;
    }
    if (!conv.language && msg.language) conv.language = msg.language;
    if (!conv.primaryLanguage && msg.language) conv.primaryLanguage = msg.language;
    if (!conv.lastDetectedLanguage && msg.language) {
      conv.lastDetectedLanguage = msg.language;
    }
    if (msg.type === 'IN') conv.status = 'open';
    await this.conversationRepository.save(conv);

    // 触发消息新事件，通知前端更新
    this.eventsService.emit({ type: 'message.new', conversationId });

    return msg.id;
  }

  /**
   * ✅ 你已有：按 messageId 全局查找
   */
  async findMessageById(
    messageId: string,
  ): Promise<{ conversationId: string; message: ChatMessage } | undefined> {
    const message = await this.messageRepository.findOne({
      where: { id: messageId },
    });
    if (!message) return undefined;

    return {
      conversationId: message.conversationId,
      message: {
        id: message.id,
        role: message.type === 'IN' ? 'user' : 'agent',
        text: message.text,
        ts: new Date(message.createdAt).getTime(),
        type: message.type,
        channel: message.channel,
        createdAt: message.createdAt.toISOString(),
        status: message.status,
      },
    };
  }

  /**
   * ✅ 解决 controller 里的 getConversationById 报错
   * （也可以直接在 controller 改成 getConversation，这里用兼容方式）
   */
  async getConversationById(conversationId: string): Promise<{
    id: string;
    storeId: string;
    channel?: string;
    customerId?: string;
    language?: string;
    primaryLanguage?: string;
    lastDetectedLanguage?: string;
    translationProvider?: string;
    translationMode?: string;
    countrySource?: string;
    messages: Array<{
      id: string;
      role: 'user' | 'agent';
      text: string;
      ts: number;
      type: string;
      channel: string;
      createdAt: string;
      status: string;
    }>;
    unreadCount: number;
    updatedAt: number;
    lock: {
      claimedBy?: string;
      claimedAt?: number;
      touchedAt?: number;
    };
  }> {
    const conversation = await this.ensureConversation(conversationId);
    const messages = await this.messageRepository.find({
      where: { conversationId },
      order: { createdAt: 'asc' },
    });

    return {
      id: conversation.id,
      storeId: conversation.storeId,
      channel: conversation.channel,
      customerId: conversation.customerId,
      language: conversation.language,
      primaryLanguage: conversation.primaryLanguage,
      lastDetectedLanguage: conversation.lastDetectedLanguage,
      translationProvider: conversation.translationProvider,
      translationMode: conversation.translationMode,
      countrySource: conversation.countrySource,
      messages: messages.map((msg) => ({
        id: msg.id,
        role: msg.type === 'IN' ? 'user' : 'agent',
        text: msg.text,
        ts: new Date(msg.createdAt).getTime(),
        type: msg.type,
        channel: msg.channel,
        createdAt: msg.createdAt.toISOString(),
        status: msg.status,
      })),
      unreadCount: conversation.unreadCount,
      updatedAt: new Date(conversation.updatedAt).getTime(),
      lock: {
        claimedBy: conversation.claimedBy || undefined,
        claimedAt: conversation.claimedBy
          ? new Date(conversation.updatedAt).getTime()
          : undefined,
        touchedAt: conversation.claimedBy
          ? new Date(conversation.updatedAt).getTime()
          : undefined,
      },
    };
  }

  /**
   * ✅ 保留原方法（之前 controller 提示你有 getConversation）
   */
  async getConversation(conversationId: string): Promise<any> {
    return this.getConversationById(conversationId);
  }

  /**
   * ✅ 解决 markRead 不存在
   * 标记已读（把 unread 清零）
   */
  async markRead(
    conversationId: string,
    lastReadMessageId?: string,
  ): Promise<{ ok: true; conversationId: string }> {
    const conv = await this.ensureConversation(conversationId);
    conv.unreadCount = 0;
    if (lastReadMessageId) {
      conv.lastReadMessageId = lastReadMessageId;
    }
    await this.conversationRepository.save(conv);
    return { ok: true, conversationId };
  }

  /**
   * ✅ 兼容旧命名（你之前我给的 markAllRead）
   */
  async markAllRead(conversationId: string) {
    return this.markRead(conversationId);
  }

  /**
   * ✅ 解决 listGrouped 不存在
   * 给前端一个“列表”视图：按是否被领取、未读数等分组
   * 你后面要更复杂再扩展字段即可
   */
  async listGrouped() {
    const conversations = await this.conversationRepository.find({
      order: { updatedAt: 'desc' },
    });

    const items = await Promise.all(
      conversations.map(async (c) => {
        const messages = await this.messageRepository.find({
          where: { conversationId: c.id },
          order: { createdAt: 'desc' },
          take: 1,
        });

        return {
          id: c.id,
          storeId: c.storeId,
          countrySource: c.countrySource,
          unreadCount: c.unreadCount,
          updatedAt: new Date(c.updatedAt).getTime(),
          lastMessage: messages.length
            ? {
                id: messages[0].id,
                text: messages[0].text,
                type: messages[0].type,
                channel: messages[0].channel,
                createdAt: messages[0].createdAt.toISOString(),
              }
            : null,
          claimedBy: c.claimedBy ?? null,
          claimedAt: c.claimedBy ? new Date(c.updatedAt).getTime() : null,
          touchedAt: c.claimedBy ? new Date(c.updatedAt).getTime() : null,
        };
      }),
    );

    const claimed = items.filter((x) => !!x.claimedBy);
    const unclaimed = items.filter((x) => !x.claimedBy);

    return {
      ok: true,
      total: items.length,
      groups: {
        claimed,
        unclaimed,
      },
      items, // 方便你前端不分组也能直接用
    };
  }

  /**
   * ✅ 解决 agent.controller.ts 的 claimConversation 不存在
   * 规则：
   * - 空锁：可领取
   * - 已被同一 agent 领取：认为 ok（幂等）
   * - 已被别人领取：返回 false
   */
  async claimConversation(
    conversationId: string,
    agentId: string,
  ): Promise<{ ok: boolean; conversationId: string }> {
    const conv = await this.ensureConversation(conversationId);

    if (!conv.claimedBy) {
      conv.claimedBy = agentId;
      await this.conversationRepository.save(conv);
      return { ok: true, conversationId };
    }

    if (conv.claimedBy === agentId) {
      // 幂等：同一个人重复领取 ok + touch
      await this.conversationRepository.save(conv);
      return { ok: true, conversationId };
    }

    // 被别人占用
    return { ok: false, conversationId };
  }

  /**
   * ✅ 解决 releaseConversation 不存在
   * 只有锁持有人才能释放；否则 false
   */
  async releaseConversation(
    conversationId: string,
    agentId: string,
  ): Promise<{ ok: boolean; conversationId: string }> {
    const conv = await this.ensureConversation(conversationId);

    if (!conv.claimedBy) return { ok: true, conversationId }; // 没锁也算释放成功（幂等）
    if (conv.claimedBy !== agentId) return { ok: false, conversationId };

    conv.claimedBy = null;
    await this.conversationRepository.save(conv);
    return { ok: true, conversationId };
  }

  /**
   * ✅ 解决 touchConversationLock 不存在
   * 给前端/坐席做心跳：只有锁持有人 touch 才 ok
   */
  async touchConversationLock(
    conversationId: string,
    agentId: string,
  ): Promise<{ ok: boolean; conversationId: string }> {
    const conv = await this.ensureConversation(conversationId);

    if (!conv.claimedBy) return { ok: false, conversationId };
    if (conv.claimedBy !== agentId) return { ok: false, conversationId };

    await this.conversationRepository.save(conv);
    return { ok: true, conversationId };
  }

  /**
   * 关闭会话
   * 只有锁持有人才能关闭会话；否则 false
   */
  async closeConversation(
    conversationId: string,
    agentId: string,
  ): Promise<{ ok: boolean; conversationId: string }> {
    const conv = await this.conversationRepository.findOne({
      where: { id: conversationId },
    });
    if (!conv) return { ok: false, conversationId };

    if (conv.claimedBy !== agentId) return { ok: false, conversationId };

    // 从数据库中删除会话及其相关消息
    await this.messageRepository.delete({ conversationId });
    await this.conversationRepository.delete({ id: conversationId });

    // 触发会话关闭事件，通知前端更新
    this.eventsService.emit({ type: 'conversation.closed', conversationId });

    return { ok: true, conversationId };
  }
}
