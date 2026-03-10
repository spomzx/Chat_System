import { Injectable } from '@nestjs/common';
import { AutoReplyService } from './auto-reply.service';
import { DebugService } from '../../common/debug/debug.service';
import { AutoReply } from './auto-reply.entity';

export type RuleMatchResult = {
  matched: boolean;
  rule?: AutoReply;
};

@Injectable()
export class RuleEngineService {
  constructor(
    private readonly autoReplyService: AutoReplyService,
    private readonly debugService: DebugService,
  ) {}

  async evaluate(input: {
    conversationId: string;
    messageId: string;
    channel?: string;
    language?: string;
    text: string;
  }): Promise<RuleMatchResult> {
    const channel = String(input.channel || '').trim();
    const language = String(input.language || '').trim();
    const text = String(input.text || '').trim();

    this.debugService.log({
      stage: 'rule_engine_checked',
      conversationId: input.conversationId,
      messageId: input.messageId,
      input: { channel: channel || null, language: language || null },
      decision: { textLength: text.length },
      output: null,
    });

    if (!text) {
      this.debugService.log({
        stage: 'rule_no_match',
        conversationId: input.conversationId,
        messageId: input.messageId,
        input: { reason: 'empty_text' },
        decision: { matched: false },
        output: null,
      });
      return { matched: false };
    }

    const rules = await this.autoReplyService.findEnabled({ channel, language });
    rules.sort((a, b) => Number(b.priority || 0) - Number(a.priority || 0));
    for (const rule of rules) {
      if (channel && rule.channel && rule.channel !== channel) continue;
      if (language && rule.language && rule.language !== language) continue;
      if (
        rule.actionType === 'template' &&
        !String(rule.templateId || '').trim()
      ) {
        this.debugService.log({
          stage: 'rule_invalid_template',
          conversationId: input.conversationId,
          messageId: input.messageId,
          input: { ruleId: rule.id },
          decision: { skipped: true, reason: 'missing_template_id' },
          output: null,
        });
        continue;
      }
      const keyword = String(rule.keyword || '').trim();
      const pattern = String(rule.matchPattern || '').trim();

      let matched = false;
      if (pattern) {
        try {
          const regex = new RegExp(pattern, 'i');
          matched = regex.test(text);
        } catch {
          matched = false;
        }
      } else if (keyword) {
        const lowerText = text.toLowerCase();
        const lowerKeyword = keyword.toLowerCase();
        if (/^[a-z0-9_-]+$/i.test(lowerKeyword)) {
          const escaped = lowerKeyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          matched = new RegExp(`\\b${escaped}\\b`, 'i').test(lowerText);
        } else {
          matched = lowerText.includes(lowerKeyword);
        }
      }

      if (matched) {
        this.debugService.log({
          stage: 'rule_matched',
          conversationId: input.conversationId,
          messageId: input.messageId,
          input: { channel: channel || null, language: language || null },
          decision: { ruleId: rule.id, actionType: rule.actionType },
          output: { templateId: rule.templateId || null },
        });
        return { matched: true, rule };
      }
    }

    this.debugService.log({
      stage: 'rule_no_match',
      conversationId: input.conversationId,
      messageId: input.messageId,
      input: { channel: channel || null, language: language || null },
      decision: { matched: false },
      output: null,
    });

    return { matched: false };
  }
}
