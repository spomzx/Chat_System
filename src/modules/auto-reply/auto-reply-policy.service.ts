import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { IntentType } from '../ai-router/enums/intent-type.enum';
import { AiRouterResult } from '../ai-router/interfaces/ai-router-result.interface';
import { AutoReplyLog } from './auto-reply-log.entity';
import { AutoReplyPolicyResult } from './auto-reply-result.interface';
import { AutoReplyConfigService } from './auto-reply-config.service';

@Injectable()
export class AutoReplyPolicyService {
  private readonly logger = new Logger(AutoReplyPolicyService.name);

  constructor(
    private readonly autoReplyConfigService: AutoReplyConfigService,
    @InjectRepository(AutoReplyLog)
    private readonly autoReplyLogRepository: Repository<AutoReplyLog>,
  ) {}

  /**
   * 评估是否允许自动回复。
   * 返回 { decision, reason }，decision 为 ALLOW / BLOCK / HUMAN_REQUIRED。
   */
  async evaluateAutoReply(
    routerResult: AiRouterResult,
    conversationId: string,
    channel?: string,
  ): Promise<AutoReplyPolicyResult> {
    const cfg = await this.autoReplyConfigService.getConfig();
    const normalizedChannel = String(channel || '').trim().toUpperCase();

    if (!cfg.AUTO_REPLY_ENABLED) {
      return { decision: 'BLOCK', reason: 'AUTO_REPLY_ENABLED=false' };
    }

    if (cfg.AUTO_REPLY_BLACKLIST_CONVERSATIONS.includes(conversationId)) {
      return { decision: 'BLOCK', reason: 'Conversation in blacklist' };
    }

    if (
      cfg.AUTO_REPLY_WHITELIST_CONVERSATIONS.length > 0 &&
      !cfg.AUTO_REPLY_WHITELIST_CONVERSATIONS.includes(conversationId)
    ) {
      return { decision: 'BLOCK', reason: 'Conversation not in whitelist' };
    }

    if (cfg.AUTO_REPLY_BLOCKED_CHANNELS.includes(normalizedChannel)) {
      return { decision: 'BLOCK', reason: 'Channel in blocked list' };
    }

    if (
      cfg.AUTO_REPLY_ALLOWED_CHANNELS.length > 0 &&
      !cfg.AUTO_REPLY_ALLOWED_CHANNELS.includes(normalizedChannel)
    ) {
      return { decision: 'BLOCK', reason: 'Channel not in allowed list' };
    }

    const intent = String(routerResult.detectedIntent || '').trim();
    if (cfg.AUTO_REPLY_BLOCKED_INTENTS.includes(intent)) {
      return { decision: 'BLOCK', reason: 'Intent in blocked list' };
    }

    if (
      cfg.AUTO_REPLY_ALLOWED_INTENTS.length > 0 &&
      !cfg.AUTO_REPLY_ALLOWED_INTENTS.includes(intent)
    ) {
      return { decision: 'BLOCK', reason: 'Intent not in allowed list' };
    }

    const baseResult = this.evaluateIntent(routerResult, cfg.AUTO_REPLY_CONFIDENCE_THRESHOLD);
    if (baseResult.decision !== 'ALLOW') {
      return baseResult;
    }

    const cooldownMs = Math.max(0, cfg.AUTO_REPLY_COOLDOWN_SECONDS) * 1000;
    const cooldownThreshold = new Date(Date.now() - cooldownMs);
    const recentCount = await this.autoReplyLogRepository.count({
      where: {
        conversationId,
        sent: true,
        createdAt: MoreThan(cooldownThreshold),
      },
    });

    if (recentCount > 0) {
      this.logger.log(
        `AutoReply BLOCK (cooldown): conv=${conversationId}, recentSent=${recentCount}`,
      );
      return {
        decision: 'BLOCK',
        reason: `Cooldown: auto-replied within ${cfg.AUTO_REPLY_COOLDOWN_SECONDS}s`,
      };
    }

    const maxPerConversation = Math.max(0, cfg.AUTO_REPLY_MAX_PER_CONVERSATION);
    const totalSent = await this.autoReplyLogRepository.count({
      where: { conversationId, sent: true },
    });

    if (totalSent >= maxPerConversation) {
      this.logger.log(
        `AutoReply BLOCK (max count): conv=${conversationId}, totalSent=${totalSent}`,
      );
      return {
        decision: 'BLOCK',
        reason: `Max auto-reply limit reached (${maxPerConversation})`,
      };
    }

    return { decision: 'ALLOW', reason: 'Policy check passed' };
  }

  /** 基于 intent + confidenceScore + toolResult 判断基础策略 */
  private evaluateIntent(
    routerResult: AiRouterResult,
    confidenceThreshold: number,
  ): AutoReplyPolicyResult {
    const intent = routerResult.detectedIntent as IntentType;

    if (intent === IntentType.HUMAN_AGENT) {
      return { decision: 'HUMAN_REQUIRED', reason: 'Intent is HUMAN_AGENT' };
    }

    if (routerResult.confidenceScore < confidenceThreshold) {
      return {
        decision: 'BLOCK',
        reason: `Confidence too low: ${routerResult.confidenceScore} < ${confidenceThreshold}`,
      };
    }

    const toolResult = routerResult.toolResult as
      | { matched?: boolean }
      | undefined;
    if (toolResult && toolResult.matched === false) {
      return {
        decision: 'BLOCK',
        reason: 'Tool result unmatched (matched=false)',
      };
    }

    return { decision: 'ALLOW', reason: `Intent ${String(intent)} passed config policy` };
  }
}
