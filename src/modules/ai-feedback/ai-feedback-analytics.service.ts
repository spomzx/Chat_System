import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { AiRouterLog } from '../ai-router/entities/ai-router-log.entity';
import { AutoReplyLog } from '../auto-reply/auto-reply-log.entity';
import { Message } from '../message/message.entity';
import { ProductKnowledge } from '../product-knowledge/entities/product-knowledge.entity';
import { AiReplyFeedbackEntity } from './entities/ai-reply-feedback.entity';
import { AiFeedbackType } from './enums/ai-feedback-type.enum';

type TrendGranularity = 'day' | 'hour';

type FeedbackCounts = {
  totalFeedback: number;
  adoptedCount: number;
  editedCount: number;
  rejectedCount: number;
  thumbsUpCount: number;
  thumbsDownCount: number;
  humanTakeoverCount: number;
  correctedCount: number;
};

type FeedbackContext = {
  intent: string;
  query: string;
  matched: boolean | null;
  reason: string;
};

type BadQuestionAggregate = {
  query: string;
  intent: string;
  count: number;
  thumbsDownCount: number;
  humanTakeoverCount: number;
  correctedCount: number;
  editedCount: number;
  badScore: number;
};

const BAD_FEEDBACK_TYPES = new Set<string>([
  AiFeedbackType.THUMBS_DOWN,
  AiFeedbackType.EDITED,
  AiFeedbackType.HUMAN_TAKEOVER,
  AiFeedbackType.CORRECTED,
]);

const SIZE_QUERY_PATTERN = /尺寸|大小|尺码|多大|多长|长度|宽度|直径|周长|size|sizing|dimension|dimensions|length|width|diameter|circumference/i;
const SHIPPING_QUERY_PATTERN = /物流|发货|多久到|几天到|时效|配送|shipping|delivery|arrive|arrival/i;
const RETURN_QUERY_PATTERN = /退款|退货|售后|退换|refund|return|after[- ]?sales/i;
const MATERIAL_QUERY_PATTERN = /材质|掉色|过敏|成分|material|fade|allergy/i;

@Injectable()
export class AiFeedbackAnalyticsService {
  constructor(
    @InjectRepository(AiReplyFeedbackEntity)
    private readonly feedbackRepository: Repository<AiReplyFeedbackEntity>,
    @InjectRepository(AiRouterLog)
    private readonly aiRouterLogRepository: Repository<AiRouterLog>,
    @InjectRepository(AutoReplyLog)
    private readonly autoReplyLogRepository: Repository<AutoReplyLog>,
    @InjectRepository(ProductKnowledge)
    private readonly productKnowledgeRepository: Repository<ProductKnowledge>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
  ) {}

  async getSummary(): Promise<
    FeedbackCounts & {
      adoptionRate: number;
      editedRate: number;
      thumbsDownRate: number;
      humanTakeoverRate: number;
      correctedRate: number;
    }
  > {
    const counts = await this.getFeedbackCounts();
    const autoReplySentCount = await this.autoReplyLogRepository.count({
      where: { sent: true },
    });

    return {
      ...counts,
      adoptionRate: this.toRatio(
        counts.adoptedCount,
        counts.adoptedCount + counts.editedCount + counts.rejectedCount,
      ),
      editedRate: this.toRatio(
        counts.editedCount,
        counts.adoptedCount + counts.editedCount,
      ),
      thumbsDownRate: this.toRatio(
        counts.thumbsDownCount,
        counts.thumbsUpCount + counts.thumbsDownCount,
      ),
      humanTakeoverRate: this.toRatio(
        counts.humanTakeoverCount,
        autoReplySentCount,
      ),
      correctedRate: this.toRatio(counts.correctedCount, autoReplySentCount),
    };
  }

  async getBadIntents(limit = 10): Promise<
    Array<{
      intent: string;
      thumbsDownCount: number;
      humanTakeoverCount: number;
      correctedCount: number;
      editedCount: number;
      badScore: number;
    }>
  > {
    const rows = await this.feedbackRepository.find({
      select: {
        messageId: true,
        sourceIntent: true,
        feedbackType: true,
      },
      where: [
        { feedbackType: AiFeedbackType.THUMBS_DOWN },
        { feedbackType: AiFeedbackType.EDITED },
        { feedbackType: AiFeedbackType.HUMAN_TAKEOVER },
        { feedbackType: AiFeedbackType.CORRECTED },
      ],
      order: { id: 'DESC' },
    });

    const contextMap = await this.loadFeedbackContextMap(
      rows.map((row) => row.messageId),
    );
    const aggregates = new Map<
      string,
      {
        intent: string;
        thumbsDownCount: number;
        humanTakeoverCount: number;
        correctedCount: number;
        editedCount: number;
      }
    >();

    for (const row of rows) {
      const intent =
        this.normalizeText(row.sourceIntent) ||
        contextMap.get(row.messageId)?.intent ||
        'UNKNOWN';
      const current = aggregates.get(intent) || {
        intent,
        thumbsDownCount: 0,
        humanTakeoverCount: 0,
        correctedCount: 0,
        editedCount: 0,
      };

      switch (row.feedbackType) {
        case AiFeedbackType.THUMBS_DOWN:
          current.thumbsDownCount += 1;
          break;
        case AiFeedbackType.HUMAN_TAKEOVER:
          current.humanTakeoverCount += 1;
          break;
        case AiFeedbackType.CORRECTED:
          current.correctedCount += 1;
          break;
        case AiFeedbackType.EDITED:
          current.editedCount += 1;
          break;
        default:
          break;
      }

      aggregates.set(intent, current);
    }

    return Array.from(aggregates.values())
      .map((item) => ({
        ...item,
        badScore: this.calculateBadScore(item),
      }))
      .sort((left, right) => {
        if (right.badScore !== left.badScore) {
          return right.badScore - left.badScore;
        }
        return right.thumbsDownCount - left.thumbsDownCount;
      })
      .slice(0, this.normalizeLimit(limit, 10, 50));
  }

  async getBadQuestions(limit = 10): Promise<BadQuestionAggregate[]> {
    const aggregates = await this.buildBadQuestionAggregates();
    return aggregates.slice(0, this.normalizeLimit(limit, 10, 50));
  }

  async getKnowledgeHints(limit = 10): Promise<
    Array<{
      intent: string;
      query: string;
      suggestedAction: string;
      reason: string;
    }>
  > {
    const [badQuestions, unmatchedGroups, knowledgeTypes] = await Promise.all([
      this.buildBadQuestionAggregates(),
      this.buildUnmatchedQuestionGroups(),
      this.loadKnowledgeTypes(),
    ]);

    const hints = new Map<
      string,
      {
        intent: string;
        query: string;
        suggestedAction: string;
        reason: string;
        score: number;
      }
    >();

    for (const item of badQuestions) {
      const hint = this.buildHintFromBadQuestion(item, knowledgeTypes);
      if (!hint) {
        continue;
      }
      const key = `${hint.intent}::${hint.query}`;
      const existing = hints.get(key);
      if (!existing || hint.score > existing.score) {
        hints.set(key, hint);
      }
    }

    for (const item of unmatchedGroups) {
      const hint = this.buildHintFromUnmatchedGroup(item, knowledgeTypes);
      const key = `${hint.intent}::${hint.query}`;
      const existing = hints.get(key);
      if (!existing || hint.score > existing.score) {
        hints.set(key, hint);
      }
    }

    return Array.from(hints.values())
      .sort((left, right) => right.score - left.score)
      .slice(0, this.normalizeLimit(limit, 10, 50))
      .map(({ score: _score, ...rest }) => rest);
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
      thumbs_up: number;
      thumbs_down: number;
      human_takeover: number;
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
        (granularity === 'hour'
          ? rangeCount * 60 * 60 * 1000
          : rangeCount * 24 * 60 * 60 * 1000),
    );

    const rows = await this.feedbackRepository.find({
      where: { createdAt: MoreThan(threshold) },
      select: {
        feedbackType: true,
        createdAt: true,
      },
      order: { createdAt: 'ASC' },
    });

    const buckets = new Map<
      string,
      {
        bucket: string;
        adopted: number;
        edited: number;
        thumbs_up: number;
        thumbs_down: number;
        human_takeover: number;
        corrected: number;
      }
    >();

    for (const row of rows) {
      const bucket = this.formatTrendBucket(row.createdAt, granularity);
      const current = buckets.get(bucket) || {
        bucket,
        adopted: 0,
        edited: 0,
        thumbs_up: 0,
        thumbs_down: 0,
        human_takeover: 0,
        corrected: 0,
      };

      switch (row.feedbackType) {
        case AiFeedbackType.ADOPTED:
          current.adopted += 1;
          break;
        case AiFeedbackType.EDITED:
          current.edited += 1;
          break;
        case AiFeedbackType.THUMBS_UP:
          current.thumbs_up += 1;
          break;
        case AiFeedbackType.THUMBS_DOWN:
          current.thumbs_down += 1;
          break;
        case AiFeedbackType.HUMAN_TAKEOVER:
          current.human_takeover += 1;
          break;
        case AiFeedbackType.CORRECTED:
          current.corrected += 1;
          break;
        default:
          break;
      }

      buckets.set(bucket, current);
    }

    return Array.from(buckets.values());
  }

  private async getFeedbackCounts(): Promise<FeedbackCounts> {
    const rows = await this.feedbackRepository.find({
      select: {
        feedbackType: true,
      },
    });

    const counts: FeedbackCounts = {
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

  private async buildBadQuestionAggregates(): Promise<BadQuestionAggregate[]> {
    const rows = await this.feedbackRepository.find({
      select: {
        messageId: true,
        sourceIntent: true,
        feedbackType: true,
      },
      where: [
        { feedbackType: AiFeedbackType.THUMBS_DOWN },
        { feedbackType: AiFeedbackType.EDITED },
        { feedbackType: AiFeedbackType.HUMAN_TAKEOVER },
        { feedbackType: AiFeedbackType.CORRECTED },
      ],
      order: { id: 'DESC' },
    });

    const contextMap = await this.loadFeedbackContextMap(
      rows.map((row) => row.messageId),
    );
    const aggregates = new Map<string, BadQuestionAggregate>();

    for (const row of rows) {
      if (!BAD_FEEDBACK_TYPES.has(row.feedbackType)) {
        continue;
      }

      const context = contextMap.get(row.messageId);
      const query = context?.query || '未关联原始问题';
      const intent =
        this.normalizeText(row.sourceIntent) || context?.intent || 'UNKNOWN';
      const key = `${intent}::${query}`;
      const current = aggregates.get(key) || {
        query,
        intent,
        count: 0,
        thumbsDownCount: 0,
        humanTakeoverCount: 0,
        correctedCount: 0,
        editedCount: 0,
        badScore: 0,
      };

      current.count += 1;
      switch (row.feedbackType) {
        case AiFeedbackType.THUMBS_DOWN:
          current.thumbsDownCount += 1;
          break;
        case AiFeedbackType.HUMAN_TAKEOVER:
          current.humanTakeoverCount += 1;
          break;
        case AiFeedbackType.CORRECTED:
          current.correctedCount += 1;
          break;
        case AiFeedbackType.EDITED:
          current.editedCount += 1;
          break;
        default:
          break;
      }

      current.badScore = this.calculateBadScore(current);
      aggregates.set(key, current);
    }

    return Array.from(aggregates.values()).sort((left, right) => {
      if (right.badScore !== left.badScore) {
        return right.badScore - left.badScore;
      }
      return right.count - left.count;
    });
  }

  private async buildUnmatchedQuestionGroups(): Promise<
    Array<{
      intent: string;
      query: string;
      unmatchedCount: number;
      score: number;
    }>
  > {
    const rows = await this.aiRouterLogRepository.find({
      select: {
        id: true,
        messageId: true,
        detectedIntent: true,
        toolInputJson: true,
        toolResultJson: true,
      },
      order: { id: 'DESC' },
      take: 2000,
    });

    const latestByMessage = new Map<string, AiRouterLog>();
    for (const row of rows) {
      if (!row.messageId || latestByMessage.has(row.messageId)) {
        continue;
      }
      latestByMessage.set(row.messageId, row);
    }

    const messageIds = Array.from(latestByMessage.keys());
    const fallbackQueryMap = await this.loadMessageQueryMap(messageIds);
    const groups = new Map<
      string,
      {
        intent: string;
        query: string;
        unmatchedCount: number;
        score: number;
      }
    >();

    for (const row of latestByMessage.values()) {
      const matched = this.extractMatched(row.toolResultJson);
      if (matched !== false) {
        continue;
      }

      const query =
        this.extractQuery(row.toolInputJson) ||
        fallbackQueryMap.get(row.messageId) ||
        '未命中知识的问题';
      const intent = this.normalizeText(row.detectedIntent) || 'UNKNOWN';
      const key = `${intent}::${query}`;
      const current = groups.get(key) || {
        intent,
        query,
        unmatchedCount: 0,
        score: 0,
      };

      current.unmatchedCount += 1;
      current.score = Number((current.unmatchedCount * 2.5).toFixed(2));
      groups.set(key, current);
    }

    return Array.from(groups.values()).sort(
      (left, right) => right.score - left.score,
    );
  }

  private async loadFeedbackContextMap(
    messageIds: string[],
  ): Promise<Map<string, FeedbackContext>> {
    const normalizedIds = Array.from(
      new Set(
        messageIds
          .map((messageId) => this.normalizeText(messageId))
          .filter((messageId) => Boolean(messageId)),
      ),
    );
    if (normalizedIds.length === 0) {
      return new Map();
    }

    const [routerRows, messageRows] = await Promise.all([
      this.aiRouterLogRepository.find({
        where: { messageId: In(normalizedIds) },
        select: {
          id: true,
          messageId: true,
          detectedIntent: true,
          toolInputJson: true,
          toolResultJson: true,
          reason: true,
        },
        order: { id: 'DESC' },
      }),
      this.messageRepository.find({
        where: { id: In(normalizedIds) },
        select: {
          id: true,
          text: true,
          originalContent: true,
          displayContentZh: true,
          displayContentUserLang: true,
        },
      }),
    ]);

    const contextMap = new Map<string, FeedbackContext>();
    for (const row of routerRows) {
      if (!row.messageId || contextMap.has(row.messageId)) {
        continue;
      }

      contextMap.set(row.messageId, {
        intent: this.normalizeText(row.detectedIntent) || 'UNKNOWN',
        query: this.extractQuery(row.toolInputJson),
        matched: this.extractMatched(row.toolResultJson),
        reason: this.normalizeText(row.reason),
      });
    }

    for (const row of messageRows) {
      const current = contextMap.get(row.id) || {
        intent: 'UNKNOWN',
        query: '',
        matched: null,
        reason: '',
      };
      if (!current.query) {
        current.query =
          this.normalizeText(row.displayContentZh) ||
          this.normalizeText(row.originalContent) ||
          this.normalizeText(row.displayContentUserLang) ||
          this.normalizeText(row.text);
      }
      contextMap.set(row.id, current);
    }

    return contextMap;
  }

  private async loadMessageQueryMap(messageIds: string[]): Promise<Map<string, string>> {
    const normalizedIds = Array.from(
      new Set(
        messageIds
          .map((messageId) => this.normalizeText(messageId))
          .filter((messageId) => Boolean(messageId)),
      ),
    );
    if (normalizedIds.length === 0) {
      return new Map();
    }

    const rows = await this.messageRepository.find({
      where: { id: In(normalizedIds) },
      select: {
        id: true,
        text: true,
        originalContent: true,
        displayContentZh: true,
        displayContentUserLang: true,
      },
    });

    return new Map(
      rows.map((row) => [
        row.id,
        this.normalizeText(row.displayContentZh) ||
          this.normalizeText(row.originalContent) ||
          this.normalizeText(row.displayContentUserLang) ||
          this.normalizeText(row.text),
      ]),
    );
  }

  private async loadKnowledgeTypes(): Promise<Set<string>> {
    const rows = await this.productKnowledgeRepository.find({
      select: {
        knowledgeType: true,
      },
    });

    return new Set(
      rows
        .map((row) => this.normalizeText(row.knowledgeType).toLowerCase())
        .filter((knowledgeType) => Boolean(knowledgeType)),
    );
  }

  private buildHintFromBadQuestion(
    item: BadQuestionAggregate,
    knowledgeTypes: Set<string>,
  ):
    | {
        intent: string;
        query: string;
        suggestedAction: string;
        reason: string;
        score: number;
      }
    | null {
    const topic = this.detectTopic(item.query);
    if (
      item.editedCount === 0 &&
      item.correctedCount === 0 &&
      item.humanTakeoverCount === 0 &&
      item.thumbsDownCount === 0
    ) {
      return null;
    }

    if (topic === 'size' && item.editedCount + item.correctedCount >= 2) {
      const hasKnowledge = knowledgeTypes.has('size');
      return {
        intent: item.intent,
        query: item.query,
        suggestedAction: hasKnowledge
          ? '补充 size 知识细节并收紧尺寸类回复模板'
          : '新增 size 知识和尺寸 FAQ',
        reason: `尺寸类问题 edited/corrected 较高（edited=${item.editedCount}, corrected=${item.correctedCount}）`,
        score: Number((item.badScore + 2).toFixed(2)),
      };
    }

    if (topic === 'shipping' && item.correctedCount + item.humanTakeoverCount >= 2) {
      return {
        intent: item.intent,
        query: item.query,
        suggestedAction: '检查物流模板、时效表述和 shipping 知识内容',
        reason: `物流类问题 corrected/human_takeover 较高（corrected=${item.correctedCount}, human_takeover=${item.humanTakeoverCount}）`,
        score: Number((item.badScore + 2).toFixed(2)),
      };
    }

    if (topic === 'material' && item.thumbsDownCount + item.editedCount >= 2) {
      return {
        intent: item.intent,
        query: item.query,
        suggestedAction: '补充材质、掉色与保养知识，并校准对应模板话术',
        reason: `材质类问题 thumbs_down/edited 偏高（thumbs_down=${item.thumbsDownCount}, edited=${item.editedCount}）`,
        score: Number((item.badScore + 1.5).toFixed(2)),
      };
    }

    if (topic === 'return' && item.humanTakeoverCount + item.correctedCount >= 2) {
      return {
        intent: item.intent,
        query: item.query,
        suggestedAction: '补充退款售后引导模板，并把售后问题拆成更细 intent',
        reason: `售后类问题需要较多人接管或纠正（human_takeover=${item.humanTakeoverCount}, corrected=${item.correctedCount}）`,
        score: Number((item.badScore + 1.5).toFixed(2)),
      };
    }

    if (item.thumbsDownCount + item.humanTakeoverCount + item.correctedCount >= 2) {
      return {
        intent: item.intent,
        query: item.query,
        suggestedAction:
          item.intent === 'ORDER_QUERY'
            ? '优化订单查询引导话术，减少客服二次接管'
            : '检查该类问题的回复模板与 intent 路由规则',
        reason: `该问题负向反馈累计较高（thumbs_down=${item.thumbsDownCount}, human_takeover=${item.humanTakeoverCount}, corrected=${item.correctedCount}）`,
        score: item.badScore,
      };
    }

    return null;
  }

  private buildHintFromUnmatchedGroup(
    item: { intent: string; query: string; unmatchedCount: number; score: number },
    knowledgeTypes: Set<string>,
  ): {
    intent: string;
    query: string;
    suggestedAction: string;
    reason: string;
    score: number;
  } {
    const topic = this.detectTopic(item.query);
    const hasKnowledge =
      (topic === 'size' && knowledgeTypes.has('size')) ||
      (topic === 'shipping' && knowledgeTypes.has('shipping')) ||
      (topic === 'material' && knowledgeTypes.has('material')) ||
      (topic === 'return' && knowledgeTypes.has('return_policy'));

    let suggestedAction = '新增 FAQ 或补齐知识召回词';
    if (topic === 'size') {
      suggestedAction = hasKnowledge
        ? '补强 size 知识召回词，并补充更直接的尺寸 FAQ'
        : '新增 size FAQ 与尺寸知识';
    } else if (topic === 'shipping') {
      suggestedAction = hasKnowledge
        ? '补强 shipping 知识召回词，并检查物流 FAQ'
        : '新增 shipping FAQ 与物流时效知识';
    } else if (topic === 'material') {
      suggestedAction = hasKnowledge
        ? '补强材质类知识召回词，并细化材质 FAQ'
        : '新增材质 FAQ 与保养知识';
    } else if (topic === 'return') {
      suggestedAction = hasKnowledge
        ? '补强售后召回词，并细化 return_policy FAQ'
        : '新增退款/售后 FAQ';
    }

    return {
      intent: item.intent,
      query: item.query,
      suggestedAction,
      reason: `该 query 反复出现 matched=false（${item.unmatchedCount} 次），说明现有知识或召回词未覆盖`,
      score: item.score,
    };
  }

  private calculateBadScore(input: {
    thumbsDownCount: number;
    editedCount: number;
    humanTakeoverCount: number;
    correctedCount: number;
  }): number {
    return Number(
      (
        input.thumbsDownCount * 1 +
        input.editedCount * 0.5 +
        input.humanTakeoverCount * 2 +
        input.correctedCount * 2
      ).toFixed(2),
    );
  }

  private detectTopic(query: string): 'size' | 'shipping' | 'return' | 'material' | 'general' {
    if (SIZE_QUERY_PATTERN.test(query)) {
      return 'size';
    }
    if (SHIPPING_QUERY_PATTERN.test(query)) {
      return 'shipping';
    }
    if (RETURN_QUERY_PATTERN.test(query)) {
      return 'return';
    }
    if (MATERIAL_QUERY_PATTERN.test(query)) {
      return 'material';
    }
    return 'general';
  }

  private extractQuery(raw?: string | null): string {
    const parsed = this.parseJson<Record<string, unknown>>(raw);
    return typeof parsed?.query === 'string'
      ? this.normalizeText(parsed.query)
      : '';
  }

  private extractMatched(raw?: string | null): boolean | null {
    const parsed = this.parseJson<Record<string, unknown>>(raw);
    if (typeof parsed?.matched === 'boolean') {
      return parsed.matched;
    }
    return null;
  }

  private parseJson<T>(raw?: string | null): T | null {
    const normalized = this.normalizeText(raw);
    if (!normalized) {
      return null;
    }

    try {
      return JSON.parse(normalized) as T;
    } catch {
      return null;
    }
  }

  private normalizeText(value?: string | null): string {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  private normalizeLimit(value: number, fallback: number, max: number): number {
    return Math.min(Math.max(Number(value || fallback), 1), max);
  }

  private toRatio(numerator: number, denominator: number): number {
    if (denominator <= 0) {
      return 0;
    }
    return Number((numerator / denominator).toFixed(4));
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