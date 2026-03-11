import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Conversation } from '../../conversation/conversation.entity';
import {
  ConversationResolutionResult,
  UnifiedInboundMessage,
} from '../contracts';

@Injectable()
export class ConversationResolverService {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
  ) {}

  async resolveConversation(
    input: UnifiedInboundMessage,
  ): Promise<ConversationResolutionResult> {
    const channelAccountId = String(input.channelAccountId || '').trim();
    const externalConversationId = String(input.externalConversationId || '').trim();
    const externalCustomerId = String(input.externalCustomerId || '').trim();
    const channelType = String(input.channelType || '').trim();
    const detectedLanguage = String(input.detectedLanguage || '').trim() || undefined;

    if (channelAccountId && externalConversationId) {
      const deterministicId = this.buildDeterministicConversationId(
        channelAccountId,
        externalConversationId,
      );
      const byExternalConversation = await this.conversationRepository.findOne({
        where: {
          id: deterministicId,
          storeId: channelAccountId,
        },
      });

      if (byExternalConversation) {
        return {
          conversation: byExternalConversation,
          isNewConversation: false,
          resolutionStrategy: 'by_external_conversation_id',
        };
      }
    }

    if (channelAccountId && externalCustomerId && channelType) {
      const byCustomerFallback = await this.conversationRepository.findOne({
        where: {
          storeId: channelAccountId,
          customerId: externalCustomerId,
          channel: channelType,
        },
        order: {
          lastMessageAt: 'DESC',
          updatedAt: 'DESC',
        },
      });

      if (byCustomerFallback) {
        return {
          conversation: byCustomerFallback,
          isNewConversation: false,
          resolutionStrategy: 'by_customer_fallback',
        };
      }
    }

    const conversation = this.conversationRepository.create({
      id: externalConversationId
        ? this.buildDeterministicConversationId(
            channelAccountId || 'unknown_account',
            externalConversationId,
          )
        : this.buildGeneratedConversationId(channelAccountId, externalCustomerId),
      storeId: channelAccountId || 'unknown_account',
      channel: channelType || 'UNKNOWN',
      customerId: externalCustomerId || undefined,
      customerDisplayName: String(input.senderName || '').trim() || undefined,
      language: detectedLanguage,
      primaryLanguage: detectedLanguage,
      lastDetectedLanguage: detectedLanguage,
      translationProvider: undefined,
      translationMode: 'auto',
      status: 'open',
      unreadCount: 0,
      priority: 0,
    });

    const saved = await this.conversationRepository.save(conversation);
    return {
      conversation: saved,
      isNewConversation: true,
      resolutionStrategy: 'created_new',
    };
  }

  private buildDeterministicConversationId(
    channelAccountId: string,
    externalConversationId: string,
  ): string {
    return `conv_${this.safeIdPart(channelAccountId)}_${this.safeIdPart(externalConversationId)}`;
  }

  private buildGeneratedConversationId(
    channelAccountId: string,
    externalCustomerId: string,
  ): string {
    const base = `${channelAccountId || 'unknown'}_${externalCustomerId || 'unknown'}`;
    return `conv_${this.safeIdPart(base)}_${Date.now()}`;
  }

  private safeIdPart(input: string): string {
    return String(input || '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .slice(0, 64);
  }
}
