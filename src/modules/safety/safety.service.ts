import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SafetyConfig } from './entities/safety-config.entity';
import { SafetyLog } from './entities/safety-log.entity';
import { SafetyDecision } from './enums/safety-decision.enum';
import { SafetyRuleType } from './enums/safety-rule-type.enum';
import { SafetyResult } from './interfaces/safety-result.interface';
import { AiRouterResult } from '../ai-router/interfaces/ai-router-result.interface';

// ─── 默认关键词种子 ────────────────────────────────────────────────────────────
const DEFAULT_KEYWORDS: Record<SafetyRuleType, string[]> = {
  [SafetyRuleType.COMPLAINT]: [
    '投诉', '举报', '你们客服', '态度很差', '态度差', '要找负责人', '找负责人',
    '要找你们领导', '找领导', '要投诉你们', '投诉你们',
    'complain', 'complaint', 'report you', 'your service is terrible',
  ],
  [SafetyRuleType.REFUND]: [
    '退款', '退货', '退钱', '赔偿', '赔偿我', '你们赔', '赔我', '负责',
    '订单丢了', '包裹丢失', '没收到货', '要退',
    'refund', 'return', 'compensation', 'compensate', 'lost my order',
    'where is my order', 'demand refund',
  ],
  [SafetyRuleType.LEGAL]: [
    '法律责任', '承担责任', '起诉', '法院', '律师', '法律手段',
    '一定到货', '保证到货', '承诺', '保证', '你们承诺', '能保证吗',
    '到不了怎么办', '延误怎么处理', '赔偿方案',
    'legal action', 'sue you', 'lawyer', 'court', 'guarantee delivery',
    'can you guarantee', 'what if it does not arrive',
  ],
  [SafetyRuleType.PRICE]: [
    '为什么这么贵', '太贵了', '能便宜吗', '便宜一点', '打折', '优惠', '最低价',
    '别家便宜', '比别家贵', '降价', '议价', '砍价', '价格商量',
    'too expensive', 'can you discount', 'cheaper', 'best price',
    'lower price', 'price negotiation', 'other shops cheaper',
  ],
  [SafetyRuleType.ABUSE]: [
    '垃圾', '骗子', '骗人', '有病', '脑子有问题', '傻', '智障', '废物',
    '烂', '坑人', '黑店', '无耻', '混蛋', '王八蛋',
    'scam', 'fraud', 'cheat', 'idiot', 'stupid service', 'terrible',
    'awful', 'trash', 'garbage service',
  ],
  [SafetyRuleType.NONE]: [],
};

// 不同规则类型对应的 SafetyDecision
const RULE_DECISION_MAP: Record<SafetyRuleType, SafetyDecision> = {
  [SafetyRuleType.COMPLAINT]: SafetyDecision.HUMAN_REQUIRED,
  [SafetyRuleType.REFUND]: SafetyDecision.HUMAN_REQUIRED,
  [SafetyRuleType.LEGAL]: SafetyDecision.HUMAN_REQUIRED,
  [SafetyRuleType.PRICE]: SafetyDecision.SUGGEST_ONLY,
  [SafetyRuleType.ABUSE]: SafetyDecision.HUMAN_REQUIRED,
  [SafetyRuleType.NONE]: SafetyDecision.SAFE,
};

const RULE_RISK_MAP: Record<SafetyRuleType, 'low' | 'medium' | 'high'> = {
  [SafetyRuleType.COMPLAINT]: 'high',
  [SafetyRuleType.REFUND]: 'high',
  [SafetyRuleType.LEGAL]: 'high',
  [SafetyRuleType.PRICE]: 'medium',
  [SafetyRuleType.ABUSE]: 'high',
  [SafetyRuleType.NONE]: 'low',
};

@Injectable()
export class SafetyService implements OnModuleInit {
  private readonly logger = new Logger(SafetyService.name);
  private keywordsCache: Record<SafetyRuleType, string[]> = { ...DEFAULT_KEYWORDS };
  private safetyEnabled = true;

  constructor(
    @InjectRepository(SafetyConfig)
    private readonly safetyConfigRepository: Repository<SafetyConfig>,
    @InjectRepository(SafetyLog)
    private readonly safetyLogRepository: Repository<SafetyLog>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedDefaultConfig();
    await this.reloadConfig();
  }

  // ─── 核心评估方法 ──────────────────────────────────────────────────────────

  async evaluate(
    message: string,
    routerResult?: AiRouterResult,
    context?: { conversationId?: string; messageId?: string },
  ): Promise<SafetyResult> {
    if (!this.safetyEnabled) {
      return this.buildResult(SafetyDecision.SAFE, SafetyRuleType.NONE, [], 'SAFETY_ENABLED=false');
    }

    const normalized = this.normalize(message);
    const hit = this.matchRules(normalized);

    const result = this.buildResult(
      RULE_DECISION_MAP[hit.ruleType],
      hit.ruleType,
      hit.matchedKeywords,
      this.buildReason(hit.ruleType, hit.matchedKeywords),
    );

    // 写日志（所有评估均记录）
    await this.writeLog(result, message, routerResult, context);

    this.logger.log(
      `Safety evaluated: decision=${result.decision}, rule=${result.ruleType}, ` +
        `keywords=[${result.matchedKeywords.join(',')}]`,
    );

    return result;
  }

  // ─── 统计接口支持方法 ──────────────────────────────────────────────────────

  async getStats(): Promise<{
    total: number;
    humanRequired: number;
    suggestOnly: number;
    autoReplyBlocked: number;
    safe: number;
  }> {
    const all = await this.safetyLogRepository.find({ order: { createdAt: 'DESC' } });
    return {
      total: all.length,
      humanRequired: all.filter((l) => l.safetyDecision === SafetyDecision.HUMAN_REQUIRED).length,
      suggestOnly: all.filter((l) => l.safetyDecision === SafetyDecision.SUGGEST_ONLY).length,
      autoReplyBlocked: all.filter((l) => l.safetyDecision === SafetyDecision.AUTO_REPLY_BLOCKED).length,
      safe: all.filter((l) => l.safetyDecision === SafetyDecision.SAFE).length,
    };
  }

  async getRecentLogs(limit = 50): Promise<SafetyLog[]> {
    return this.safetyLogRepository.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async getTopRules(limit = 5): Promise<Array<{ ruleType: string; count: number }>> {
    const logs = await this.safetyLogRepository.find();
    const counts: Record<string, number> = {};
    for (const log of logs) {
      counts[log.ruleType] = (counts[log.ruleType] ?? 0) + 1;
    }
    return Object.entries(counts)
      .map(([ruleType, count]) => ({ ruleType, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  // ─── 私有方法 ──────────────────────────────────────────────────────────────

  /** 归一化：小写、去除多余空白 */
  private normalize(text: string): string {
    return String(text || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** 按优先级依次匹配规则（COMPLAINT/REFUND/LEGAL/ABUSE 优先，PRICE 次之） */
  private matchRules(normalized: string): { ruleType: SafetyRuleType; matchedKeywords: string[] } {
    const priorityOrder: SafetyRuleType[] = [
      SafetyRuleType.COMPLAINT,
      SafetyRuleType.REFUND,
      SafetyRuleType.LEGAL,
      SafetyRuleType.ABUSE,
      SafetyRuleType.PRICE,
    ];

    for (const ruleType of priorityOrder) {
      const keywords = this.keywordsCache[ruleType] ?? [];
      const matched = keywords.filter((kw) => normalized.includes(kw.toLowerCase()));
      if (matched.length > 0) {
        return { ruleType, matchedKeywords: matched };
      }
    }

    return { ruleType: SafetyRuleType.NONE, matchedKeywords: [] };
  }

  private buildResult(
    decision: SafetyDecision,
    ruleType: SafetyRuleType,
    matchedKeywords: string[],
    reason: string,
  ): SafetyResult {
    return {
      decision,
      ruleType,
      matchedKeywords,
      reason,
      riskLevel: RULE_RISK_MAP[ruleType],
    };
  }

  private buildReason(ruleType: SafetyRuleType, keywords: string[]): string {
    if (ruleType === SafetyRuleType.NONE) return 'No safety rule matched';
    return `Matched ${ruleType} rule via keywords: [${keywords.join(', ')}]`;
  }

  private async writeLog(
    result: SafetyResult,
    rawText: string,
    routerResult?: AiRouterResult,
    context?: { conversationId?: string; messageId?: string },
  ): Promise<void> {
    try {
      await this.safetyLogRepository.save(
        this.safetyLogRepository.create({
          conversationId: context?.conversationId,
          messageId: context?.messageId,
          detectedIntent: routerResult?.detectedIntent,
          safetyDecision: result.decision,
          ruleType: result.ruleType,
          matchedKeywords: result.matchedKeywords.join(','),
          reason: result.reason,
          rawText: rawText.substring(0, 500),
          riskLevel: result.riskLevel,
        }),
      );
    } catch (err) {
      this.logger.error('Failed to write safety log', err);
    }
  }

  // ─── 配置管理 ──────────────────────────────────────────────────────────────

  async reloadConfig(): Promise<void> {
    try {
      const configs = await this.safetyConfigRepository.find();
      const cfgMap: Record<string, string> = {};
      for (const cfg of configs) {
        cfgMap[cfg.configKey] = cfg.configValue;
      }

      this.safetyEnabled = cfgMap['SAFETY_ENABLED'] !== 'false';

      const parseKeywords = (key: string, ruleType: SafetyRuleType): void => {
        if (cfgMap[key]) {
          try {
            const parsed = JSON.parse(cfgMap[key]);
            if (Array.isArray(parsed)) {
              this.keywordsCache[ruleType] = parsed;
            }
          } catch {
            // 保留默认
          }
        }
      };

      parseKeywords('SAFETY_COMPLAINT_KEYWORDS', SafetyRuleType.COMPLAINT);
      parseKeywords('SAFETY_REFUND_KEYWORDS', SafetyRuleType.REFUND);
      parseKeywords('SAFETY_LEGAL_KEYWORDS', SafetyRuleType.LEGAL);
      parseKeywords('SAFETY_PRICE_KEYWORDS', SafetyRuleType.PRICE);
      parseKeywords('SAFETY_ABUSE_KEYWORDS', SafetyRuleType.ABUSE);
    } catch (err) {
      this.logger.warn('Failed to reload safety config, using defaults', err);
    }
  }

  private async seedDefaultConfig(): Promise<void> {
    const defaults: Array<{ configKey: string; configValue: string; description: string }> = [
      {
        configKey: 'SAFETY_ENABLED',
        configValue: 'true',
        description: '是否启用 Safety Layer（true/false）',
      },
      {
        configKey: 'SAFETY_COMPLAINT_KEYWORDS',
        configValue: JSON.stringify(DEFAULT_KEYWORDS[SafetyRuleType.COMPLAINT]),
        description: '投诉类关键词列表（JSON 数组）',
      },
      {
        configKey: 'SAFETY_REFUND_KEYWORDS',
        configValue: JSON.stringify(DEFAULT_KEYWORDS[SafetyRuleType.REFUND]),
        description: '退款/退货/赔偿类关键词列表（JSON 数组）',
      },
      {
        configKey: 'SAFETY_LEGAL_KEYWORDS',
        configValue: JSON.stringify(DEFAULT_KEYWORDS[SafetyRuleType.LEGAL]),
        description: '法律/责任/承诺类关键词列表（JSON 数组）',
      },
      {
        configKey: 'SAFETY_PRICE_KEYWORDS',
        configValue: JSON.stringify(DEFAULT_KEYWORDS[SafetyRuleType.PRICE]),
        description: '价格争议类关键词列表（JSON 数组）',
      },
      {
        configKey: 'SAFETY_ABUSE_KEYWORDS',
        configValue: JSON.stringify(DEFAULT_KEYWORDS[SafetyRuleType.ABUSE]),
        description: '激烈情绪/辱骂类关键词列表（JSON 数组）',
      },
      {
        configKey: 'SAFETY_FORCE_HUMAN_INTENTS',
        configValue: JSON.stringify(['HUMAN_AGENT']),
        description: '强制转人工的 Intent 列表（JSON 数组）',
      },
      {
        configKey: 'SAFETY_BLOCK_AUTO_REPLY_INTENTS',
        configValue: JSON.stringify([]),
        description: '禁止自动回复的 Intent 列表（JSON 数组）',
      },
    ];

    for (const item of defaults) {
      const existing = await this.safetyConfigRepository.findOne({
        where: { configKey: item.configKey },
      });
      if (!existing) {
        await this.safetyConfigRepository.save(
          this.safetyConfigRepository.create(item),
        );
      }
    }

    this.logger.log('Safety default config seeded');
  }
}
