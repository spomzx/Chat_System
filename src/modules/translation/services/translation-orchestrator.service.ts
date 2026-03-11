import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Conversation } from '../../conversation/conversation.entity';
import { Message } from '../../message/message.entity';
import {
  TranslationMode,
  TranslationPurpose,
  TranslationRecordStatus,
  TranslationReviewStatus,
  TranslationStatus,
} from '../contracts';
import { TranslationRecord } from '../entities/translation-record.entity';
import { TranslationProviderFactory } from './translation-provider.factory';

@Injectable()
export class TranslationOrchestratorService {
  constructor(
    private readonly configService: ConfigService,
    private readonly providerFactory: TranslationProviderFactory,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    @InjectRepository(TranslationRecord)
    private readonly translationRecordRepository: Repository<TranslationRecord>,
  ) {}

  async processInboundTranslation(messageId: string): Promise<{
    translatedContent: string;
    providerName: string;
    sourceLanguage: string;
    targetLanguage: string;
    translationStatus: TranslationStatus;
  }> {
    const message = await this.messageRepository.findOne({ where: { id: messageId } });
    if (!message) {
      throw new Error(`message_not_found:${messageId}`);
    }

    const conversation = await this.conversationRepository.findOne({
      where: { id: message.conversationId },
    });
    if (!conversation) {
      throw new Error(`conversation_not_found:${message.conversationId}`);
    }

    const sourceText = String(message.originalContent || message.text || '').trim();
    const mode = this.resolveTranslationMode(conversation.translationMode);
    const provider = this.providerFactory.getProvider(conversation.translationProvider);
    const startAt = Date.now();

    message.translationStatus = TranslationStatus.PENDING;
    await this.messageRepository.save(message);

    try {
      const detectedLanguage = await provider.detectLanguage(sourceText);
      const normalizedSourceLanguage = this.normalizeLanguage(detectedLanguage || 'auto');

      conversation.lastDetectedLanguage = normalizedSourceLanguage;
      if (!conversation.primaryLanguage) {
        conversation.primaryLanguage = normalizedSourceLanguage;
      }
      if (!conversation.language) {
        conversation.language = conversation.primaryLanguage;
      }
      if (!conversation.translationProvider) {
        conversation.translationProvider = provider.name;
      }
      if (!conversation.translationMode) {
        conversation.translationMode = mode;
      }
      await this.conversationRepository.save(conversation);

      let translatedText = sourceText;
      if (mode !== TranslationMode.DISABLED && normalizedSourceLanguage !== 'zh-CN') {
        const result = await provider.translate({
          sourceText,
          sourceLanguage: normalizedSourceLanguage,
          targetLanguage: 'zh-CN',
          purpose: TranslationPurpose.INBOUND_TO_ZH,
        });
        translatedText = result.translatedText || sourceText;
      }

      message.originalContent = sourceText;
      message.originalLanguage = normalizedSourceLanguage;
      message.displayContentZh = translatedText;
      message.displayContentUserLang = sourceText;
      message.translatedTargetLanguage = 'zh-CN';
      message.translationProvider = provider.name;
      message.translationStatus = TranslationStatus.TRANSLATED;
      message.isTranslationChecked = mode === TranslationMode.REVIEW ? false : message.isTranslationChecked;
      await this.messageRepository.save(message);

      await this.translationRecordRepository.save(
        this.translationRecordRepository.create({
          messageId: message.id,
          conversationId: conversation.id,
          sourceLanguage: normalizedSourceLanguage,
          targetLanguage: 'zh-CN',
          sourceText,
          translatedText,
          providerName: provider.name,
          translationPurpose: TranslationPurpose.INBOUND_TO_ZH,
          status: TranslationRecordStatus.SUCCESS,
          reviewStatus:
            mode === TranslationMode.REVIEW
              ? TranslationReviewStatus.PENDING
              : TranslationReviewStatus.APPROVED,
          latencyMs: Date.now() - startAt,
        }),
      );

      return {
        translatedContent: translatedText,
        providerName: provider.name,
        sourceLanguage: normalizedSourceLanguage,
        targetLanguage: 'zh-CN',
        translationStatus: TranslationStatus.TRANSLATED,
      };
    } catch (error) {
      message.translationStatus = TranslationStatus.FAILED;
      await this.messageRepository.save(message);

      await this.translationRecordRepository.save(
        this.translationRecordRepository.create({
          messageId: message.id,
          conversationId: conversation.id,
          sourceLanguage: message.originalLanguage || 'auto',
          targetLanguage: 'zh-CN',
          sourceText,
          translatedText: sourceText,
          providerName: provider.name,
          translationPurpose: TranslationPurpose.INBOUND_TO_ZH,
          status: TranslationRecordStatus.FAILED,
          reviewStatus: TranslationReviewStatus.PENDING,
          latencyMs: Date.now() - startAt,
          errorMessage: error instanceof Error ? error.message : String(error),
        }),
      );

      return {
        translatedContent: sourceText,
        providerName: provider.name,
        sourceLanguage: message.originalLanguage || 'auto',
        targetLanguage: 'zh-CN',
        translationStatus: TranslationStatus.FAILED,
      };
    }
  }

  async processOutboundTranslation(messageId: string): Promise<{
    translatedContent: string;
    providerName: string;
    sourceLanguage: string;
    targetLanguage: string;
    translationStatus: TranslationStatus;
  }> {
    const message = await this.messageRepository.findOne({ where: { id: messageId } });
    if (!message) {
      throw new Error(`message_not_found:${messageId}`);
    }

    const conversation = await this.conversationRepository.findOne({
      where: { id: message.conversationId },
    });
    if (!conversation) {
      throw new Error(`conversation_not_found:${message.conversationId}`);
    }

    const provider = this.providerFactory.getProvider(conversation.translationProvider);
    const mode = this.resolveTranslationMode(conversation.translationMode);
    const sourceLanguage = this.resolveAgentLanguage();
    const targetLanguage = this.resolveTargetLanguage(conversation, sourceLanguage);
    const sourceText = String(message.originalContent || message.text || '').trim();
    const startAt = Date.now();

    message.translationStatus = TranslationStatus.PENDING;
    await this.messageRepository.save(message);

    try {
      let translatedText = sourceText;
      if (mode !== TranslationMode.DISABLED && targetLanguage !== sourceLanguage) {
        const result = await provider.translate({
          sourceText,
          sourceLanguage,
          targetLanguage,
          purpose: TranslationPurpose.OUTBOUND_TO_USER,
        });
        translatedText = result.translatedText || sourceText;
      }

      message.originalContent = sourceText;
      message.originalLanguage = sourceLanguage;
      message.displayContentZh = sourceText;
      message.displayContentUserLang = translatedText;
      message.translatedTargetLanguage = targetLanguage;
      message.translationProvider = provider.name;
      message.translationStatus = TranslationStatus.TRANSLATED;
      message.translationConfidence = message.translationConfidence ?? undefined;
      await this.messageRepository.save(message);

      await this.translationRecordRepository.save(
        this.translationRecordRepository.create({
          messageId: message.id,
          conversationId: conversation.id,
          sourceLanguage,
          targetLanguage,
          sourceText,
          translatedText,
          providerName: provider.name,
          translationPurpose: TranslationPurpose.OUTBOUND_TO_USER,
          status: TranslationRecordStatus.SUCCESS,
          reviewStatus:
            mode === TranslationMode.REVIEW
              ? TranslationReviewStatus.PENDING
              : TranslationReviewStatus.APPROVED,
          latencyMs: Date.now() - startAt,
        }),
      );

      return {
        translatedContent: translatedText,
        providerName: provider.name,
        sourceLanguage,
        targetLanguage,
        translationStatus: TranslationStatus.TRANSLATED,
      };
    } catch (error) {
      message.translationStatus = TranslationStatus.FAILED;
      await this.messageRepository.save(message);

      await this.translationRecordRepository.save(
        this.translationRecordRepository.create({
          messageId: message.id,
          conversationId: conversation.id,
          sourceLanguage,
          targetLanguage,
          sourceText,
          translatedText: sourceText,
          providerName: provider.name,
          translationPurpose: TranslationPurpose.OUTBOUND_TO_USER,
          status: TranslationRecordStatus.FAILED,
          reviewStatus: TranslationReviewStatus.PENDING,
          latencyMs: Date.now() - startAt,
          errorMessage: error instanceof Error ? error.message : String(error),
        }),
      );

      return {
        translatedContent: sourceText,
        providerName: provider.name,
        sourceLanguage,
        targetLanguage,
        translationStatus: TranslationStatus.FAILED,
      };
    }
  }

  async reviewTranslation(input: {
    translationRecordId: string;
    reviewerId?: string;
    approved?: boolean;
    correctedText?: string;
    reviewNote?: string;
  }): Promise<{ ok: boolean }> {
    const record = await this.translationRecordRepository.findOne({
      where: { id: input.translationRecordId },
    });
    if (!record) {
      return { ok: false };
    }

    const approved = input.approved !== false;
    record.status = TranslationRecordStatus.REVIEWED;
    record.reviewStatus = approved
      ? TranslationReviewStatus.APPROVED
      : TranslationReviewStatus.CORRECTED;
    record.reviewedBy = input.reviewerId;
    record.reviewNote = input.reviewNote;
    if (!approved && input.correctedText) {
      record.translatedText = input.correctedText;
    }

    await this.translationRecordRepository.save(record);

    const message = await this.messageRepository.findOne({
      where: { id: record.messageId },
    });
    if (message) {
      message.translationStatus = TranslationStatus.CHECKED;
      message.isTranslationChecked = true;
      if (!approved && input.correctedText) {
        message.displayContentZh =
          record.translationPurpose === TranslationPurpose.INBOUND_TO_ZH
            ? input.correctedText
            : message.displayContentZh;
        message.displayContentUserLang =
          record.translationPurpose === TranslationPurpose.OUTBOUND_TO_USER
            ? input.correctedText
            : message.displayContentUserLang;
      }
      await this.messageRepository.save(message);
    }

    return { ok: true };
  }

  private resolveTargetLanguage(
    conversation: Conversation,
    fallbackLanguage: string,
  ): string {
    return this.normalizeLanguage(
      String(
        conversation.primaryLanguage ||
          conversation.lastDetectedLanguage ||
          fallbackLanguage,
      ).trim(),
    );
  }

  private resolveTranslationMode(mode?: string): TranslationMode {
    const configured = String(
      mode || this.configService.get<string>('DEFAULT_TRANSLATION_MODE') || 'auto',
    )
      .trim()
      .toLowerCase();

    if (configured === TranslationMode.REVIEW) {
      return TranslationMode.REVIEW;
    }
    if (configured === TranslationMode.DISABLED) {
      return TranslationMode.DISABLED;
    }
    return TranslationMode.AUTO;
  }

  private resolveAgentLanguage(): string {
    return this.normalizeLanguage(
      String(this.configService.get<string>('DEFAULT_AGENT_LANGUAGE') || 'zh-CN').trim(),
    );
  }

  private normalizeLanguage(input: string): string {
    const normalized = String(input || '').trim();
    if (!normalized) return 'auto';
    const lower = normalized.toLowerCase();
    if (lower === 'zh' || lower === 'zh-cn') return 'zh-CN';
    if (lower === 'en' || lower === 'en-us') return 'en-US';
    if (lower === 'th' || lower === 'th-th') return 'th-TH';
    if (lower === 'vi' || lower === 'vi-vn') return 'vi-VN';
    return normalized;
  }
}
