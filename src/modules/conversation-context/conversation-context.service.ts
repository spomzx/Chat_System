import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message } from '../message/message.entity';
import {
  ConversationContext,
  ConversationContextMessage,
  ContextMessageRole,
} from './interfaces/conversation-context.interface';

const MAX_CONTEXT_MESSAGES = 5;
const MAX_CONTEXT_CHARS = 1000;

@Injectable()
export class ConversationContextService {
  private readonly logger = new Logger(ConversationContextService.name);

  constructor(
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
  ) {}

  /**
   * 获取会话历史上下文（当前消息之前的最近 N 条）
   */
  async getContext(
    conversationId: string,
    excludeMessageId?: string,
  ): Promise<ConversationContext> {
    if (!conversationId) {
      return { conversationId: '', messages: [], totalLoaded: 0 };
    }

    // 多取一条以便排除当前消息后仍有 5 条
    const raw = await this.messageRepository.find({
      where: { conversationId },
      order: { createdAt: 'DESC' },
      take: MAX_CONTEXT_MESSAGES + 2,
    });

    const filtered = excludeMessageId
      ? raw.filter((m) => m.id !== excludeMessageId)
      : raw;

    // 只取最近 5 条，然后反转为时间正序
    const recent = filtered.slice(0, MAX_CONTEXT_MESSAGES).reverse();

    let totalChars = 0;
    const messages: ConversationContextMessage[] = [];

    for (const m of recent) {
      const content = String(m.originalContent || m.text || '').trim();
      const translatedContent = String(m.displayContentZh || '').trim();
      const contentForCount = translatedContent || content;

      if (totalChars + contentForCount.length > MAX_CONTEXT_CHARS) {
        break;
      }
      totalChars += contentForCount.length;

      messages.push({
        role: this.resolveRole(m),
        content,
        translatedContent: translatedContent || undefined,
        createdAt: m.createdAt.toISOString(),
      });
    }

    this.logger.debug(
      `Context loaded for conversation ${conversationId}: ${messages.length} messages, ${totalChars} chars`,
    );

    return {
      conversationId,
      messages,
      totalLoaded: messages.length,
    };
  }

  private resolveRole(message: Message): ContextMessageRole {
    const direction = String(message.direction || message.type || '').toUpperCase();
    const senderRole = String(message.senderRole || '').toLowerCase();

    if (direction === 'OUT') {
      if (senderRole === 'ai') return ContextMessageRole.AI;
      return ContextMessageRole.AGENT;
    }
    return ContextMessageRole.USER;
  }
}
