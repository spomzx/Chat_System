import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Brackets } from 'typeorm';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Conversation } from '../conversation/conversation.entity';
import { Message } from '../message/message.entity';
import { AiFeedbackService } from '../ai-feedback/ai-feedback.service';
import { UnifiedMessageFlowService } from './services';

type ConsoleDirection = 'IN' | 'OUT';
const DEFAULT_CONVERSATION_LIMIT = 30;
const DEFAULT_MESSAGE_LIMIT = 50;
const MAX_PAGE_LIMIT = 100;

@Controller({ path: 'console', version: '1' })
@UseGuards(JwtAuthGuard)
export class ChatConsoleController {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    private readonly unifiedMessageFlowService: UnifiedMessageFlowService,
    private readonly aiFeedbackService: AiFeedbackService,
  ) {}

  @Get('conversations')
  async listConversations(
    @Query('limit', new DefaultValuePipe(DEFAULT_CONVERSATION_LIMIT), ParseIntPipe)
    limitInput: number,
    @Query('cursor') cursor?: string,
  ) {
    const limit = this.normalizeLimit(limitInput, DEFAULT_CONVERSATION_LIMIT);
    const cursorPayload = this.decodeCursor(cursor);
    const sortExpr = 'COALESCE(conversation.lastMessageAt, conversation.updatedAt)';

    const query = this.conversationRepository
      .createQueryBuilder('conversation')
      .orderBy(sortExpr, 'DESC')
      .addOrderBy('conversation.id', 'DESC')
      .take(limit + 1);

    if (cursorPayload?.sortAt && cursorPayload?.id) {
      query.andWhere(
        new Brackets((qb) => {
          qb.where(`${sortExpr} < :cursorSortAt`, {
            cursorSortAt: cursorPayload.sortAt,
          }).orWhere(
            `${sortExpr} = :cursorSortAt AND conversation.id < :cursorId`,
            {
              cursorSortAt: cursorPayload.sortAt,
              cursorId: cursorPayload.id,
            },
          );
        }),
      );
    }

    const conversations = await query.getMany();
    const hasMore = conversations.length > limit;
    const pageItems = hasMore ? conversations.slice(0, limit) : conversations;

    const latestMessages = await Promise.all(
      pageItems.map((conversation) =>
        this.messageRepository.findOne({
          where: { conversationId: conversation.id },
          order: { createdAt: 'DESC' },
        }),
      ),
    );

    const items = pageItems.map((conversation, index) => {
      const latestMessage = latestMessages[index];
      const detectedLanguage =
        this.nonEmpty(
          conversation.lastDetectedLanguage,
          conversation.primaryLanguage,
          conversation.language,
          latestMessage?.originalLanguage,
          latestMessage?.language,
        ) || 'unknown';

      return {
        id: conversation.id,
        customerDisplayName:
          this.nonEmpty(conversation.customerDisplayName, conversation.customerId) ||
          `访客 ${conversation.id.slice(-6)}`,
        externalCustomerId: conversation.customerId || null,
        channelType: conversation.channel || 'unknown',
        lastMessagePreview: this.getMessagePreview(latestMessage),
        lastMessageTime:
          latestMessage?.createdAt?.toISOString() ||
          conversation.lastMessageAt?.toISOString() ||
          conversation.updatedAt.toISOString(),
        unreadCount: Number(conversation.unreadCount || 0),
        detectedLanguage,
        status: conversation.status || 'open',
        priority: Number(conversation.priority || 0),
        translationProvider: conversation.translationProvider || 'default',
        translationMode: conversation.translationMode || 'auto',
        countryCode: conversation.countrySource || null,
        storeId: conversation.storeId,
        claimedBy: conversation.claimedBy || null,
        lastReadMessageId: conversation.lastReadMessageId || null,
        lastMessageStatus: latestMessage?.status || null,
        lastMessageDirection: this.resolveDirection(latestMessage),
      };
    });

    const lastItem = items[items.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? this.encodeCursor({
            sortAt: this.nonEmpty(lastItem.lastMessageTime),
            id: this.nonEmpty(lastItem.id),
          })
        : null;

    const total = await this.conversationRepository.count();

    return {
      items,
      nextCursor,
      meta: {
        total,
        channels: Array.from(new Set(items.map((item) => item.channelType))).sort(),
        statuses: Array.from(new Set(items.map((item) => item.status))).sort(),
      },
    };
  }

  @Get('conversations/:id')
  async getConversationDetail(@Param('id') conversationId: string) {
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw new NotFoundException('conversation not found');
    }

    const latestBatch = await this.getConversationMessagesPage(conversationId, {
      limit: DEFAULT_MESSAGE_LIMIT,
    });
    const messages = latestBatch.messages;

    const lastActivityAt = this.resolveLastActivityAt(conversation, messages);

    const payload = {
      conversation: {
        id: conversation.id,
        status: conversation.status || 'open',
        priority: Number(conversation.priority || 0),
        channelType: conversation.channel || 'unknown',
        storeId: conversation.storeId,
        translationProvider: conversation.translationProvider || 'default',
        translationMode: conversation.translationMode || 'auto',
        unreadCount: Number(conversation.unreadCount || 0),
        lastReadMessageId: conversation.lastReadMessageId || null,
        claimedBy: conversation.claimedBy || null,
        primaryLanguage: conversation.primaryLanguage || null,
        lastDetectedLanguage: conversation.lastDetectedLanguage || null,
        language: conversation.language || null,
        countryCode: conversation.countrySource || null,
        lastActivityAt,
        createdAt: conversation.createdAt.toISOString(),
        updatedAt: conversation.updatedAt.toISOString(),
      },
      customer: {
        displayName:
          this.nonEmpty(conversation.customerDisplayName, conversation.customerId) ||
          `访客 ${conversation.id.slice(-6)}`,
        externalCustomerId: conversation.customerId || null,
        channelType: conversation.channel || 'unknown',
        countryCode: conversation.countrySource || null,
        primaryLanguage: conversation.primaryLanguage || null,
        lastDetectedLanguage: conversation.lastDetectedLanguage || null,
        translationProvider: conversation.translationProvider || 'default',
        translationMode: conversation.translationMode || 'auto',
        recentActiveAt: lastActivityAt,
      },
      messages: messages.map((message) => this.formatMessage(message)),
      meta: {
        messageCount: await this.messageRepository.count({
          where: { conversationId },
        }),
        messagesNextCursor: latestBatch.nextCursor,
      },
    };

    return {
      ...payload,
      data: payload,
    };
  }

  @Get('conversations/:id/messages')
  async getConversationMessages(
    @Param('id') conversationId: string,
    @Query('limit', new DefaultValuePipe(DEFAULT_MESSAGE_LIMIT), ParseIntPipe)
    limitInput: number,
    @Query('cursor') cursor?: string,
  ) {
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw new NotFoundException('conversation not found');
    }

    const page = await this.getConversationMessagesPage(conversationId, {
      limit: this.normalizeLimit(limitInput, DEFAULT_MESSAGE_LIMIT),
      cursor,
    });

    return {
      conversationId,
      messages: page.messages.map((message) => this.formatMessage(message)),
      nextCursor: page.nextCursor,
      meta: {
        limit: page.limit,
      },
    };
  }

  @Post('conversations/:id/read')
  async markConversationRead(
    @Param('id') conversationId: string,
    @Body()
    body: {
      lastReadMessageId?: string;
    },
  ) {
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw new NotFoundException('conversation not found');
    }

    let lastReadMessageId = this.nonEmpty(body?.lastReadMessageId);
    if (!lastReadMessageId) {
      const latest = await this.messageRepository.findOne({
        where: { conversationId },
        order: { createdAt: 'DESC' },
      });
      lastReadMessageId = latest?.id;
    }

    conversation.unreadCount = 0;
    conversation.lastReadMessageId = lastReadMessageId || null;
    await this.conversationRepository.save(conversation);

    return {
      ok: true,
      conversationId,
      unreadCount: conversation.unreadCount,
      lastReadMessageId: conversation.lastReadMessageId,
    };
  }

  @Post('conversations/:id/reply')
  async replyToConversation(
    @Param('id') conversationId: string,
    @Req() req: any,
    @Body()
    body: {
      text?: string;
      originalContent?: string;
      contentType?: string;
      replyToMessageId?: string;
      aiSuggestionContext?: {
        messageId?: string;
        sourceId?: string;
        originalSuggestionText?: string;
      };
    },
  ) {
    const text = this.nonEmpty(body?.text, body?.originalContent);
    if (!text) {
      throw new BadRequestException('text is required');
    }

    const agentId =
      this.nonEmpty(
        req?.user?.username,
        req?.user?.userId ? String(req.user.userId) : '',
      ) || '';
    if (!agentId) {
      throw new BadRequestException('missing agent identity');
    }

    const result = await this.unifiedMessageFlowService.handleAgentReply({
      conversationId,
      agentId,
      originalContent: text,
      contentType: this.nonEmpty(body?.contentType, 'text') || 'text',
      replyToMessageId: this.nonEmpty(body?.replyToMessageId) || undefined,
    });

    const savedMessage = await this.messageRepository.findOne({
      where: { id: result.messageId },
    });

    if (String(result.status || '').toUpperCase() !== 'FAILED') {
      const suggestionContext = body?.aiSuggestionContext;
      if (
        suggestionContext?.sourceId &&
        suggestionContext?.messageId &&
        suggestionContext?.originalSuggestionText
      ) {
        await this.aiFeedbackService.captureSuggestionOutcome({
          conversationId,
          messageId: String(suggestionContext.messageId).trim(),
          sourceId: String(suggestionContext.sourceId).trim(),
          originalSuggestionText: String(suggestionContext.originalSuggestionText).trim(),
          finalSentText: text,
          operatorId: agentId,
        });
      }

      await this.aiFeedbackService.captureAutoReplyIntervention({
        conversationId,
        finalSentText: text,
        operatorId: agentId,
      });
    }

    return {
      ok: true,
      messageId: result.messageId,
      status: result.status,
      sendResult: result.sendResult,
      message: savedMessage ? this.formatMessage(savedMessage) : null,
    };
  }

  private formatMessage(message: Message) {
    const direction = this.resolveDirection(message);
    const isInbound = direction === 'IN';
    const originalContent = this.nonEmpty(message.originalContent, message.text) || '';
    const originalLanguage =
      this.nonEmpty(message.originalLanguage, message.language) ||
      (isInbound ? 'auto' : 'zh-CN');
    const displayContentZh =
      this.nonEmpty(
        message.displayContentZh,
        !isInbound ? originalContent : '',
        originalLanguage === 'zh-CN' ? originalContent : '',
      ) || '';
    const displayContentUserLang =
      this.nonEmpty(message.displayContentUserLang, isInbound ? originalContent : '') || '';

    return {
      id: message.id,
      direction,
      senderRole: message.senderRole || (isInbound ? 'user' : 'agent'),
      type: message.type,
      status: message.status,
      createdAt: message.createdAt.toISOString(),
      sentAt: message.sentAt?.toISOString() || null,
      receivedAt: message.receivedAt?.toISOString() || null,
      originalContent,
      originalLanguage,
      displayContentZh,
      displayContentUserLang,
      translatedTargetLanguage:
        message.translatedTargetLanguage || (isInbound ? 'zh-CN' : null),
      translationStatus: message.translationStatus || 'pending',
      translationProvider: message.translationProvider || null,
      translationConfidence: message.translationConfidence ?? null,
      isTranslationChecked: Boolean(message.isTranslationChecked),
      externalMessageId: message.externalMessageId || null,
      errorMessage: message.errorMessage || null,
      channelType: message.channel || 'unknown',
      aiRouter: (message.rawPayload as Record<string, unknown> | undefined)?.aiRouter || null,
      aiReplySuggestion:
        (message.rawPayload as Record<string, unknown> | undefined)?.aiReplySuggestion ||
        null,
      autoReply: (message.rawPayload as Record<string, unknown> | undefined)?.autoReply || null,
    };
  }

  private getMessagePreview(message?: Message | null): string {
    if (!message) return '暂无消息';
    return (
      this.nonEmpty(
        message.displayContentZh,
        message.displayContentUserLang,
        message.originalContent,
        message.text,
      ) || '暂无消息'
    );
  }

  private resolveDirection(message?: Message | null): ConsoleDirection {
    return String(message?.direction || message?.type || 'IN').toUpperCase() === 'OUT'
      ? 'OUT'
      : 'IN';
  }

  private resolveLastActivityAt(
    conversation: Conversation,
    messages: Message[],
  ): string | null {
    const latestMessage = messages[messages.length - 1];
    return (
      latestMessage?.createdAt?.toISOString() ||
      conversation.lastMessageAt?.toISOString() ||
      conversation.updatedAt?.toISOString() ||
      null
    );
  }

  private nonEmpty(...values: Array<string | null | undefined>): string | undefined {
    for (const value of values) {
      const normalized = String(value || '').trim();
      if (normalized) {
        return normalized;
      }
    }
    return undefined;
  }

  private normalizeLimit(limitInput: number, fallback: number): number {
    const normalized = Number.isFinite(limitInput) ? Number(limitInput) : fallback;
    if (!normalized || normalized <= 0) return fallback;
    return Math.min(normalized, MAX_PAGE_LIMIT);
  }

  private encodeCursor(payload: {
    sortAt?: string;
    id?: string;
  }): string | null {
    if (!payload.sortAt || !payload.id) {
      return null;
    }

    return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  }

  private decodeCursor(cursor?: string): {
    sortAt?: string;
    id?: string;
  } | null {
    const normalized = this.nonEmpty(cursor);
    if (!normalized) return null;

    try {
      const decoded = Buffer.from(normalized, 'base64url').toString('utf8');
      const payload = JSON.parse(decoded) as { sortAt?: string; id?: string };
      return {
        sortAt: this.nonEmpty(payload.sortAt),
        id: this.nonEmpty(payload.id),
      };
    } catch {
      throw new BadRequestException('invalid cursor');
    }
  }

  private async getConversationMessagesPage(
    conversationId: string,
    options: {
      limit: number;
      cursor?: string;
    },
  ): Promise<{
    messages: Message[];
    nextCursor: string | null;
    limit: number;
  }> {
    const limit = this.normalizeLimit(options.limit, DEFAULT_MESSAGE_LIMIT);
    const cursorPayload = this.decodeCursor(options.cursor);

    const query = this.messageRepository
      .createQueryBuilder('message')
      .where('message.conversationId = :conversationId', { conversationId })
      .orderBy('message.createdAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .take(limit + 1);

    if (cursorPayload?.sortAt && cursorPayload?.id) {
      query.andWhere(
        new Brackets((qb) => {
          qb.where('message.createdAt < :cursorCreatedAt', {
            cursorCreatedAt: cursorPayload.sortAt,
          }).orWhere(
            'message.createdAt = :cursorCreatedAt AND message.id < :cursorId',
            {
              cursorCreatedAt: cursorPayload.sortAt,
              cursorId: cursorPayload.id,
            },
          );
        }),
      );
    }

    const batch = await query.getMany();
    const hasMore = batch.length > limit;
    const page = hasMore ? batch.slice(0, limit) : batch;
    const oldest = page[page.length - 1];

    return {
      // 返回按时间升序，方便前端直接渲染。
      messages: page.reverse(),
      nextCursor:
        hasMore && oldest
          ? this.encodeCursor({
              sortAt: oldest.createdAt?.toISOString(),
              id: oldest.id,
            })
          : null,
      limit,
    };
  }
}