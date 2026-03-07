import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AutoReply } from './auto-reply.entity';

@Injectable()
export class AutoReplyService {
  constructor(
    @InjectRepository(AutoReply) private autoReplyRepository: Repository<AutoReply>,
  ) {}

  async findAll(): Promise<AutoReply[]> {
    return this.autoReplyRepository.find({
      order: { priority: 'DESC', createdAt: 'ASC' },
    });
  }

  async findEnabled(): Promise<AutoReply[]> {
    return this.autoReplyRepository.find({
      where: { enabled: true },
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

  async create(input: { keyword: string; matchPattern: string; replyText: string; priority?: number; groupName?: string; sites?: string[]; enabled?: boolean }): Promise<AutoReply> {
    const normalized = String(input.keyword || '').trim();
    if (!normalized) {
      throw new BadRequestException('keyword 不能为空');
    }

    const existing = await this.autoReplyRepository.findOne({ where: { keyword: normalized } });
    if (existing) {
      throw new BadRequestException(`keyword "${normalized}" 已存在`);
    }

    const matchPattern = String(input.matchPattern || '').trim();
    if (!matchPattern) {
      throw new BadRequestException('matchPattern 不能为空');
    }

    const replyText = String(input.replyText || '').trim();
    if (!replyText) {
      throw new BadRequestException('replyText 不能为空');
    }

    try {
      new RegExp(matchPattern, 'i');
    } catch (e: any) {
      throw new BadRequestException(`matchPattern 不是有效的正则表达式: ${e.message}`);
    }

    const item = this.autoReplyRepository.create({
      keyword: normalized,
      matchPattern,
      replyText,
      groupName: this.normalizeGroupName(input.groupName),
      sites: this.normalizeSites(input.sites),
      priority: Number(input.priority || 0),
      enabled: input.enabled === undefined ? true : Boolean(input.enabled),
    });

    return this.autoReplyRepository.save(item);
  }

  async update(id: number, input: Partial<{ keyword: string; matchPattern: string; replyText: string; enabled: boolean; priority?: number; groupName?: string; sites?: string[] }>): Promise<AutoReply> {
    const item = await this.findById(id);

    if (input.keyword !== undefined) {
      const normalized = String(input.keyword || '').trim();
      if (!normalized) {
        throw new BadRequestException('keyword 不能为空');
      }

      if (normalized !== item.keyword) {
        const existing = await this.autoReplyRepository.findOne({ where: { keyword: normalized } });
        if (existing) {
          throw new BadRequestException(`keyword "${normalized}" 已存在`);
        }
        item.keyword = normalized;
      }
    }

    if (input.matchPattern !== undefined) {
      const pattern = String(input.matchPattern || '').trim();
      if (!pattern) {
        throw new BadRequestException('matchPattern 不能为空');
      }

      try {
        new RegExp(pattern, 'i');
      } catch (e: any) {
        throw new BadRequestException(`matchPattern 不是有效的正则表达式: ${e.message}`);
      }

      item.matchPattern = pattern;
    }

    if (input.replyText !== undefined) {
      const text = String(input.replyText || '').trim();
      if (!text) {
        throw new BadRequestException('replyText 不能为空');
      }
      item.replyText = text;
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

  async testMatch(input: { text: string; id?: number }): Promise<{ matched: boolean; replyText?: string }> {
    const text = String(input.text || '').trim();
    if (!text) {
      return { matched: false };
    }

    const rules = await this.findEnabled();
    for (const rule of rules) {
      if (input.id !== undefined && input.id !== rule.id) {
        continue;
      }

      try {
        const regex = new RegExp(rule.matchPattern, 'i');
        if (regex.test(text)) {
          return { matched: true, replyText: rule.replyText };
        }
      } catch {
        // 忽略无效正则
      }
    }

    return { matched: false };
  }
}
