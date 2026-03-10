import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AutoReply } from './auto-reply.entity';
import { MessageTemplateService } from './template/message.template.service';

@Injectable()
export class AutoReplyService implements OnModuleInit {
  constructor(
    @InjectRepository(AutoReply)
    private autoReplyRepository: Repository<AutoReply>,
    private templateService: MessageTemplateService,
  ) {}

  async onModuleInit() {
    await this.seedRules();
    await this.syncTemplateRules();
  }

  private isEmptyTemplateId(value?: string): boolean {
    return !String(value || '').trim();
  }

  async findAll(filters?: {
    channel?: string;
    language?: string;
    enabled?: boolean;
  }): Promise<AutoReply[]> {
    const where: Record<string, unknown> = {};
    if (filters?.channel) where.channel = filters.channel;
    if (filters?.language) where.language = filters.language;
    if (typeof filters?.enabled === 'boolean') where.enabled = filters.enabled;

    return this.autoReplyRepository.find({
      where: Object.keys(where).length ? where : undefined,
      order: { priority: 'DESC', createdAt: 'ASC' },
    });
  }

  async findEnabled(filters?: {
    channel?: string;
    language?: string;
  }): Promise<AutoReply[]> {
    const where: Record<string, unknown> = { enabled: true };
    if (filters?.channel) where.channel = filters.channel;
    if (filters?.language) where.language = filters.language;

    return this.autoReplyRepository.find({
      where,
      order: { priority: 'DESC', createdAt: 'ASC' },
    });
  }

  async findById(id: number): Promise<AutoReply> {
    const item = await this.autoReplyRepository.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(`自动回复规则 ${id} 不存在`);
    }
    return item;
  }

  private normalizeGroupName(groupName?: string): string {
    const value = String(groupName || '').trim();
    return value || '默认分组';
  }

  private normalizeSites(sites?: string[]): string[] {
    if (!Array.isArray(sites)) {
      return [];
    }
    const cleaned = sites
      .map((item) => String(item || '').trim())
      .filter((item) => item.length > 0);
    return Array.from(new Set(cleaned));
  }

  async create(input: {
    keyword?: string;
    matchPattern?: string;
    replyText?: string;
    channel?: string;
    language?: string;
    intent?: string;
    actionType?: 'template' | 'ai' | 'handoff';
    templateId?: string;
    priority?: number;
    groupName?: string;
    sites?: string[];
    enabled?: boolean;
  }): Promise<AutoReply> {
    const normalized = String(input.keyword || '').trim();
    const matchPattern = String(input.matchPattern || '').trim();
    if (!normalized && !matchPattern) {
      throw new BadRequestException('keyword 或 matchPattern 至少需要一个');
    }

    const channel = String(input.channel || '').trim() || undefined;
    const language = String(input.language || '').trim() || undefined;

    if (normalized) {
      const existing = await this.autoReplyRepository.findOne({
        where: { keyword: normalized, channel, language },
      });
      if (existing) {
        throw new BadRequestException(
          `keyword "${normalized}" 在当前 channel/language 已存在`,
        );
      }
    }

    const replyText = String(input.replyText || '').trim();

    if (matchPattern) {
      try {
        new RegExp(matchPattern, 'i');
      } catch (e: any) {
        throw new BadRequestException(
          `matchPattern 不是有效的正则表达式: ${e.message}`,
        );
      }
    }

    const item = this.autoReplyRepository.create({
      keyword: normalized || undefined,
      matchPattern: matchPattern || undefined,
      replyText: replyText || undefined,
      channel: channel || undefined,
      language: language || undefined,
      intent: String(input.intent || '').trim() || undefined,
      actionType: (input.actionType || 'template').toString(),
      templateId: String(input.templateId || '').trim() || undefined,
      groupName: this.normalizeGroupName(input.groupName),
      sites: this.normalizeSites(input.sites),
      priority: Number(input.priority || 0),
      enabled: input.enabled === undefined ? true : Boolean(input.enabled),
    });

    return this.autoReplyRepository.save(item);
  }

  async update(
    id: number,
    input: Partial<{
      keyword: string;
      matchPattern: string;
      replyText: string;
      channel: string;
      language: string;
      intent: string;
      actionType: 'template' | 'ai' | 'handoff';
      templateId: string;
      enabled: boolean;
      priority?: number;
      groupName?: string;
      sites?: string[];
    }>,
  ): Promise<AutoReply> {
    const item = await this.findById(id);

    const nextKeyword =
      input.keyword !== undefined
        ? String(input.keyword || '').trim()
        : String(item.keyword || '').trim();
    const nextPattern =
      input.matchPattern !== undefined
        ? String(input.matchPattern || '').trim()
        : String(item.matchPattern || '').trim();

    if (!nextKeyword && !nextPattern) {
      throw new BadRequestException('keyword 或 matchPattern 至少需要一个');
    }

    if (input.keyword !== undefined) {
      if (nextKeyword) {
        if (nextKeyword !== item.keyword) {
          const channel = String(item.channel || '').trim() || undefined;
          const language = String(item.language || '').trim() || undefined;
          const existing = await this.autoReplyRepository.findOne({
            where: { keyword: nextKeyword, channel, language },
          });
          if (existing) {
            throw new BadRequestException(
              `keyword "${nextKeyword}" 在当前 channel/language 已存在`,
            );
          }
        }
        item.keyword = nextKeyword;
      } else {
        item.keyword = undefined;
      }
    }

    if (input.matchPattern !== undefined) {
      if (nextPattern) {
        try {
          new RegExp(nextPattern, 'i');
        } catch (e: any) {
          throw new BadRequestException(
            `matchPattern 不是有效的正则表达式: ${e.message}`,
          );
        }
        item.matchPattern = nextPattern;
      } else {
        item.matchPattern = undefined;
      }
    }

    if (input.replyText !== undefined) {
      const text = String(input.replyText || '').trim();
      item.replyText = text || undefined;
    }

    if (input.channel !== undefined) {
      item.channel = String(input.channel || '').trim() || undefined;
    }

    if (input.language !== undefined) {
      item.language = String(input.language || '').trim() || undefined;
    }

    if (input.intent !== undefined) {
      item.intent = String(input.intent || '').trim() || undefined;
    }

    if (input.actionType !== undefined) {
      item.actionType = String(input.actionType || '').trim() || 'template';
    }

    if (input.templateId !== undefined) {
      item.templateId = String(input.templateId || '').trim() || undefined;
    }

    if (input.enabled !== undefined) {
      item.enabled = Boolean(input.enabled);
    }

    if (input.priority !== undefined) {
      item.priority = Number(input.priority || 0);
    }

    if (input.groupName !== undefined) {
      item.groupName = this.normalizeGroupName(input.groupName);
    }

    if (input.sites !== undefined) {
      item.sites = this.normalizeSites(input.sites);
    }

    return this.autoReplyRepository.save(item);
  }

  async delete(id: number): Promise<{ ok: boolean }> {
    const item = await this.findById(id);
    await this.autoReplyRepository.delete(id);
    return { ok: true };
  }

  async testMatch(input: {
    text: string;
    id?: number;
    channel?: string;
    language?: string;
  }): Promise<{ matched: boolean; replyText?: string }> {
    const text = String(input.text || '').trim();
    if (!text) {
      return { matched: false };
    }

    const channel = String(input.channel || '').trim();
    const language = String(input.language || '').trim();

    const rules = await this.findEnabled({ channel, language });
    for (const rule of rules) {
      if (input.id !== undefined && input.id !== rule.id) {
        continue;
      }

      if (channel && rule.channel && rule.channel !== channel) {
        continue;
      }

      if (language && rule.language && rule.language !== language) {
        continue;
      }

      const pattern = String(rule.matchPattern || '').trim();
      const keyword = String(rule.keyword || '').trim();
      try {
        if (pattern) {
          const regex = new RegExp(pattern, 'i');
          if (regex.test(text)) {
            return { matched: true, replyText: rule.replyText };
          }
        } else if (keyword && text.toLowerCase().includes(keyword.toLowerCase())) {
          return { matched: true, replyText: rule.replyText };
        }
      } catch {
        // 忽略无效正则
      }
    }

    return { matched: false };
  }

  private async seedRules() {
    const existing = await this.autoReplyRepository.count();
    if (existing > 0) return;

    const templates = await this.templateService.listTemplates({
      channel: 'TIKTOK_SHOP',
    });

    const byName = new Map(templates.map((t) => [t.name, t]));

    const seedRules = [
      {
        name: 'shipping',
        keyword: 'shipping',
        language: 'en-US',
        templateName: 'shipping_en',
      },
      {
        name: 'shipping',
        keyword: '物流',
        language: 'zh-CN',
        templateName: 'shipping_zh',
      },
      {
        name: 'return',
        keyword: 'return',
        language: 'en-US',
        templateName: 'return_en',
      },
      {
        name: 'return',
        keyword: '退货',
        language: 'zh-CN',
        templateName: 'return_zh',
      },
      {
        name: 'order',
        keyword: 'order',
        language: 'en-US',
        templateName: 'order_en',
      },
      {
        name: 'order',
        keyword: '订单',
        language: 'zh-CN',
        templateName: 'order_zh',
      },
      {
        name: 'price',
        keyword: 'price',
        language: 'en-US',
        templateName: 'price_en',
      },
      {
        name: 'price',
        keyword: '价格',
        language: 'zh-CN',
        templateName: 'price_zh',
      },
    ];

    const entities = seedRules
      .map((seed, index) => {
        const template = byName.get(seed.templateName);
        if (!template) return null;
        return this.autoReplyRepository.create({
          keyword: seed.keyword,
          matchPattern: undefined,
          replyText: undefined,
          channel: 'TIKTOK_SHOP',
          language: seed.language,
          intent: undefined,
          actionType: 'template',
          templateId: template.id,
          groupName: '默认分组',
          sites: ['TIKTOK'],
          enabled: true,
          priority: 100 - index,
        });
      })
      .filter((item) => item !== null) as AutoReply[];

    if (!entities.length) return;
    await this.autoReplyRepository.save(entities);
  }

  private async syncTemplateRules(): Promise<void> {
    const templates = await this.templateService.listTemplates({
      channel: 'TIKTOK_SHOP',
    });
    const byName = new Map(templates.map((t) => [t.name, t]));

    // 禁用无 templateId 的模板规则，避免误命中后返回空模板。
    const brokenTemplateRules = await this.autoReplyRepository.find({
      where: { actionType: 'template', enabled: true },
    });

    for (const rule of brokenTemplateRules) {
      if (!this.isEmptyTemplateId(rule.templateId)) continue;
      rule.enabled = false;
      await this.autoReplyRepository.save(rule);
    }

    const desiredRules: Array<{
      keyword: string;
      language: string;
      templateName: string;
      matchPattern?: string;
      priority: number;
    }> = [
      {
        keyword: 'shipping',
        language: 'en-US',
        templateName: 'shipping_en',
        matchPattern: '\\bshipping\\b',
        priority: 100,
      },
      {
        keyword: '物流',
        language: 'zh-CN',
        templateName: 'shipping_zh',
        matchPattern: '物流',
        priority: 99,
      },
      {
        keyword: 'return',
        language: 'en-US',
        templateName: 'return_en',
        matchPattern: '\\breturn\\b|\\brefund\\b',
        priority: 98,
      },
      {
        keyword: '退货',
        language: 'zh-CN',
        templateName: 'return_zh',
        matchPattern: '退货|退款',
        priority: 97,
      },
      {
        keyword: 'order',
        language: 'en-US',
        templateName: 'order_en',
        // 避免把 ordering 误命中为 order。
        matchPattern: '\\border\\b|\\btracking\\b',
        priority: 96,
      },
      {
        keyword: '订单',
        language: 'zh-CN',
        templateName: 'order_zh',
        matchPattern: '订单|物流状态',
        priority: 95,
      },
      {
        keyword: 'price',
        language: 'en-US',
        templateName: 'price_en',
        matchPattern: '\\bprice\\b|\\bcost\\b|\\bfee\\b',
        priority: 94,
      },
      {
        keyword: '价格',
        language: 'zh-CN',
        templateName: 'price_zh',
        matchPattern: '价格|多少钱|费用',
        priority: 93,
      },
    ];

    for (const item of desiredRules) {
      const template = byName.get(item.templateName);
      if (!template) continue;

      // auto_reply.keyword 在库里是全局唯一，优先按 keyword 复用历史规则行。
      const existing = await this.autoReplyRepository.findOne({
        where: { keyword: item.keyword },
      });

      if (existing) {
        existing.templateId = template.id;
        existing.matchPattern = item.matchPattern;
        existing.priority = item.priority;
        existing.enabled = true;
        await this.autoReplyRepository.save(existing);
        continue;
      }

      await this.autoReplyRepository.save(
        this.autoReplyRepository.create({
          keyword: item.keyword,
          matchPattern: item.matchPattern,
          channel: 'TIKTOK_SHOP',
          language: item.language,
          actionType: 'template',
          templateId: template.id,
          groupName: '默认分组',
          sites: ['TIKTOK'],
          enabled: true,
          priority: item.priority,
        }),
      );
    }
  }
}
