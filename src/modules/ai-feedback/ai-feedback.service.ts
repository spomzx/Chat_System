import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { AutoReplyLog } from '../auto-reply/auto-reply-log.entity';
import { AiReplySuggestionEntity } from '../ai-reply/entities/ai-reply-suggestion.entity';
import { CreateAiFeedbackDto } from './dto/create-ai-feedback.dto';
import { AiReplyFeedbackEntity } from './entities/ai-reply-feedback.entity';
import {
  AI_FEEDBACK_AUTO_REPLY_TYPES,
  AI_FEEDBACK_OUTCOME_TYPES,
  AiFeedbackType,
} from './enums/ai-feedback-type.enum';
import {
  AiFeedbackOperatorType,
  AiFeedbackSourceType,
} from './enums/ai-feedback-source-type.enum';

type TrendGranularity = 'day' | 'hour';

@Injectable()
export class AiFeedbackService {
  private readonly logger = new Logger(AiFeedbackService.name);

  constructor(
    @InjectRepository(AiReplyFeedbackEntity)
    private readonly feedbackRepository: Repository<AiReplyFeedbackEntity>,
    @InjectRepository(AiReplySuggestionEntity)
    private readonly suggestionRepository: Repository<AiReplySuggestionEntity>,
    @InjectRepository(AutoReplyLog)
    private readonly autoReplyLogRepository: Repository<AutoReplyLog>,
  ) {}

  async createFeedback(dto: CreateAiFeedbackDto): Promise<AiReplyFeedbackEntity> {
    const sourceMeta = await this.resolveSourceMetadata(dto.sourceType, dto.sourceId);
    const normalized = this.feedbackRepository.create({
      conversationId: String(dto.conversationId || '').trim(),
      messageId: String(dto.messageId || '').trim(),
      sourceType: dto.sourceType,
      sourceId: String(dto.sourceId || '').trim(),
      feedbackType: dto.feedbackType,
      originalSuggestionText:
        this.normalizeText(dto.originalSuggestionText) || sourceMeta.originalSuggestionText,
      finalSentText: this.normalizeText(dto.finalSentText) || undefined,
      diffRatio:
        typeof dto.diffRatio === 'number'
          ? this.clampRatio(dto.diffRatio)
          : this.resolveDiffRatio(dto.originalSuggestionText, dto.finalSentText),
      sourceIntent: sourceMeta.sourceIntent,
      operatorType: dto.operatorType || AiFeedbackOperatorType.AGENT,
      operatorId: this.normalizeText(dto.operatorId) || undefined,
      reason: this.normalizeText(dto.reason) || undefined,
    });

    const exact = await this.feedbackRepository.findOne({
      where: {
        messageId: normalized.messageId,
        sourceType: normalized.sourceType,
        sourceId: normalized.sourceId,
        feedbackType: normalized.feedbackType,
      },
      order: { id: 'DESC' },
    });
    if (exact) {
      return exact;
    }

    return this.feedbackRepository.save(normalized);
  }

  async captureSuggestionOutcome(input: {
    conversationId: string;
    messageId: string;
    sourceId: string;
    originalSuggestionText: string;
    finalSentText: string;
    operatorId?: string;
  }): Promise<AiReplyFeedbackEntity | null> {
    const originalSuggestionText = this.normalizeText(input.originalSuggestionText);
    const finalSentText = this.normalizeText(input.finalSentText);
    if (!originalSuggestionText || !finalSentText || !input.sourceId) {
      return null;
    }

    const existing = await this.findExistingOutcome(
      input.messageId,
      AiFeedbackSourceType.SUGGESTION,
      input.sourceId,
      [...AI_FEEDBACK_OUTCOME_TYPES],
    );
    if (existing) {
      return existing;
    }

    const diffRatio = this.calculateDiffRatio(originalSuggestionText, finalSentText);
    const feedbackType =
      diffRatio < 0.15 ? AiFeedbackType.ADOPTED : AiFeedbackType.EDITED;

    return this.createFeedback({
      conversationId: input.conversationId,
      messageId: input.messageId,
      sourceType: AiFeedbackSourceType.SUGGESTION,
      sourceId: input.sourceId,
      feedbackType,
      originalSuggestionText,
      finalSentText,
      diffRatio,
      operatorType: AiFeedbackOperatorType.AGENT,
      operatorId: this.normalizeText(input.operatorId) || undefined,
    });
  }

  async captureAutoReplyIntervention(input: {
    conversationId: string;
    finalSentText: string;
    operatorId?: string;
    windowMinutes?: number;
  }): Promise<AiReplyFeedbackEntity | null> {
    const finalSentText = this.normalizeText(input.finalSentText);
    if (!input.conversationId || !finalSentText) {
      return null;
    }

    const threshold = new Date(
      Date.now() - Math.max(1, Number(input.windowMinutes || 5)) * 60 * 1000,
    );
    const autoReplyLog = await this.autoReplyLogRepository.findOne({
      where: {
        conversationId: input.conversationId,
        sent: true,
        createdAt: MoreThan(threshold),
      },
      order: { id: 'DESC' },
    });

    if (!autoReplyLog) {
      return null;
    }

    const sourceId = String(autoReplyLog.id);
    const existing = await this.findExistingOutcome(
      autoReplyLog.messageId,
      AiFeedbackSourceType.AUTO_REPLY,
      sourceId,
      [...AI_FEEDBACK_AUTO_REPLY_TYPES],
    );
    if (existing) {
      return existing;
    }

    const originalSuggestionText = this.normalizeText(autoReplyLog.replyText);
    const diffRatio = originalSuggestionText
      ? this.calculateDiffRatio(originalSuggestionText, finalSentText)
      : undefined;
    const feedbackType =
      originalSuggestionText && typeof diffRatio === 'number' && diffRatio >= 0.15
        ? AiFeedbackType.CORRECTED
        : AiFeedbackType.HUMAN_TAKEOVER;

    const created = await this.createFeedback({
      conversationId: input.conversationId,
      messageId: autoReplyLog.messageId,
      sourceType: AiFeedbackSourceType.AUTO_REPLY,
      sourceId,
      feedbackType,
      originalSuggestionText: originalSuggestionText || undefined,
      finalSentText,
      diffRatio,
      operatorType: AiFeedbackOperatorType.AGENT,
      operatorId: this.normalizeText(input.operatorId) || undefined,
    });

    this.logger.log(
      `Auto reply intervention captured: conversation=${input.conversationId}, sourceId=${sourceId}, type=${feedbackType}`,
    );

    return created;
  }

  async getByMessageId(messageId: string): Promise<AiReplyFeedbackEntity[]> {
    return this.feedbackRepository.find({
      where: { messageId },
      order: { id: 'DESC' },
    });
  }

  async getStats(): Promise<Record<string, number>> {
    const rows = await this.feedbackRepository.find({
      select: {
        feedbackType: true,
      },
    });

    const counts = {
      totalFeedback: rows.length,
      adoptedCount: 0,
      editedCount: 0,
      rejectedCount: 0,
      thumbsUpCount: 0,
      thumbsDownCount: 0,
      humanTakeoverCount: 0,
      correctedCount: 0,
    };

    for (const row of rows) {
      switch (row.feedbackType) {
        case AiFeedbackType.ADOPTED:
          counts.adoptedCount += 1;
          break;
        case AiFeedbackType.EDITED:
          counts.editedCount += 1;
          break;
        case AiFeedbackType.REJECTED:
          counts.rejectedCount += 1;
          break;
        case AiFeedbackType.THUMBS_UP:
          counts.thumbsUpCount += 1;
          break;
        case AiFeedbackType.THUMBS_DOWN:
          counts.thumbsDownCount += 1;
          break;
        case AiFeedbackType.HUMAN_TAKEOVER:
          counts.humanTakeoverCount += 1;
          break;
        case AiFeedbackType.CORRECTED:
          counts.correctedCount += 1;
          break;
        default:
          break;
      }
    }

    return counts;
  }

  async getTrend(input?: {
    granularity?: TrendGranularity;
    days?: number;
    hours?: number;
  }): Promise<
    Array<{
      bucket: string;
      adopted: number;
      edited: number;
      thumbsUp: number;
      thumbsDown: number;
      humanTakeover: number;
      corrected: number;
    }>
  > {
    const granularity: TrendGranularity =
      input?.granularity === 'hour' ? 'hour' : 'day';
    const rangeCount =
      granularity === 'hour'
        ? Math.max(1, Math.min(Number(input?.hours || 24), 168))
        : Math.max(1, Math.min(Number(input?.days || 7), 90));
    const threshold = new Date(
      Date.now() -
        (granularity === 'hour' ? rangeCount * 60 * 60 * 1000 : rangeCount * 24 * 60 * 60 * 1000),
    );

    const rows = await this.feedbackRepository.find({
      where: { createdAt: MoreThan(threshold) },
      order: { createdAt: 'ASC' },
    });

    const buckets = new Map<
      string,
      {
        bucket: string;
        adopted: number;
        edited: number;
        thumbsUp: number;
        thumbsDown: number;
        humanTakeover: number;
        corrected: number;
      }
    >();

    for (const row of rows) {
      const bucket = this.formatTrendBucket(row.createdAt, granularity);
      if (!buckets.has(bucket)) {
        buckets.set(bucket, {
          bucket,
          adopted: 0,
          edited: 0,
          thumbsUp: 0,
          thumbsDown: 0,
          humanTakeover: 0,
          corrected: 0,
        });
      }

      const current = buckets.get(bucket)!;
      switch (row.feedbackType) {
        case AiFeedbackType.ADOPTED:
          current.adopted += 1;
          break;
        case AiFeedbackType.EDITED:
          current.edited += 1;
          break;
        case AiFeedbackType.THUMBS_UP:
          current.thumbsUp += 1;
          break;
        case AiFeedbackType.THUMBS_DOWN:
          current.thumbsDown += 1;
          break;
        case AiFeedbackType.HUMAN_TAKEOVER:
          current.humanTakeover += 1;
          break;
        case AiFeedbackType.CORRECTED:
          current.corrected += 1;
          break;
        default:
          break;
      }
    }

    return Array.from(buckets.values());
  }

  async getTopProblems(limit = 5): Promise<{
    thumbsDown: Array<{ intent: string; count: number }>;
    corrected: Array<{ intent: string; count: number }>;
    humanTakeover: Array<{ intent: string; count: number }>;
  }> {
    const rows = await this.feedbackRepository.find({
      where: [
        { feedbackType: AiFeedbackType.THUMBS_DOWN },
        { feedbackType: AiFeedbackType.CORRECTED },
        { feedbackType: AiFeedbackType.HUMAN_TAKEOVER },
      ],
    });

    return {
      thumbsDown: this.aggregateIntentCounts(rows, AiFeedbackType.THUMBS_DOWN, limit),
      corrected: this.aggregateIntentCounts(rows, AiFeedbackType.CORRECTED, limit),
      humanTakeover: this.aggregateIntentCounts(
        rows,
        AiFeedbackType.HUMAN_TAKEOVER,
        limit,
      ),
    };
  }

  calculateDiffRatio(originalText: string, finalText: string): number {
    const left = this.normalizeForDiff(originalText);
    const right = this.normalizeForDiff(finalText);
    if (!left && !right) return 0;
    if (!left || !right) return 1;
    if (left === right) return 0;

    const rows = left.length + 1;
    const cols = right.length + 1;
    const matrix: number[][] = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => 0),
    );

    for (let row = 0; row < rows; row += 1) {
      matrix[row][0] = row;
    }
    for (let col = 0; col < cols; col += 1) {
      matrix[0][col] = col;
    }

    for (let row = 1; row < rows; row += 1) {
      for (let col = 1; col < cols; col += 1) {
        const cost = left[row - 1] === right[col - 1] ? 0 : 1;
        matrix[row][col] = Math.min(
          matrix[row - 1][col] + 1,
          matrix[row][col - 1] + 1,
          matrix[row - 1][col - 1] + cost,
        );
      }
    }

    const distance = matrix[rows - 1][cols - 1];
    return Number((distance / Math.max(left.length, right.length, 1)).toFixed(4));
  }

  private async resolveSourceMetadata(sourceType: string, sourceId: string): Promise<{
    originalSuggestionText?: string;
    sourceIntent?: string;
  }> {
    if (sourceType === AiFeedbackSourceType.SUGGESTION) {
      const suggestion = await this.suggestionRepository.findOne({
        where: { id: Number(sourceId) },
      });
      return {
        originalSuggestionText: suggestion?.suggestionTextZh,
        sourceIntent: suggestion?.detectedIntent,
      };
    }

    if (sourceType === AiFeedbackSourceType.AUTO_REPLY) {
      const autoReplyLog = await this.autoReplyLogRepository.findOne({
        where: { id: Number(sourceId) },
      });
      return {
        originalSuggestionText: autoReplyLog?.replyText,
        sourceIntent: autoReplyLog?.intent,
      };
    }

    return {};
  }

  private async findExistingOutcome(
    messageId: string,
    sourceType: AiFeedbackSourceType,
    sourceId: string,
    feedbackTypes: string[],
  ): Promise<AiReplyFeedbackEntity | null> {
    for (const feedbackType of feedbackTypes) {
      const existing = await this.feedbackRepository.findOne({
        where: { messageId, sourceType, sourceId, feedbackType },
        order: { id: 'DESC' },
      });
      if (existing) {
        return existing;
      }
    }

    return null;
  }

  private aggregateIntentCounts(
    rows: AiReplyFeedbackEntity[],
    feedbackType: AiFeedbackType,
    limit: number,
  ): Array<{ intent: string; count: number }> {
    const counts = new Map<string, number>();
    for (const row of rows) {
      if (row.feedbackType !== feedbackType) continue;
      const intent = this.normalizeText(row.sourceIntent) || 'UNKNOWN';
      counts.set(intent, (counts.get(intent) || 0) + 1);
    }

    return Array.from(counts.entries())
      .map(([intent, count]) => ({ intent, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, Math.max(1, Math.min(Number(limit || 5), 20)));
  }

  private resolveDiffRatio(
    originalText?: string,
    finalText?: string,
  ): number | undefined {
    const original = this.normalizeText(originalText);
    const final = this.normalizeText(finalText);
    if (!original || !final) {
      return undefined;
    }
    return this.calculateDiffRatio(original, final);
  }

  private normalizeText(value?: string | null): string {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  private normalizeForDiff(value: string): string {
    return this.normalizeText(value).toLowerCase();
  }

  private clampRatio(value: number): number {
    return Number(Math.max(0, Math.min(1, value)).toFixed(4));
  }

  private formatTrendBucket(date: Date, granularity: TrendGranularity): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    if (granularity === 'day') {
      return `${year}-${month}-${day}`;
    }
    const hour = String(date.getHours()).padStart(2, '0');
    return `${year}-${month}-${day} ${hour}:00`;
  }
}