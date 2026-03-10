import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MessageTemplate } from './message.template.interface';
import { MessageTemplateEntity } from './message.template.entity';

function nowIso() {
  return new Date().toISOString();
}

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
}

@Injectable()
export class MessageTemplateService implements OnModuleInit {
  constructor(
    @InjectRepository(MessageTemplateEntity)
    private templateRepository: Repository<MessageTemplateEntity>,
  ) {}

  async onModuleInit() {
    await this.seedTemplates();
  }

  /**
   * 从模板内容中提取变量
   */
  private extractVariables(content: string): string[] {
    const variables = new Set<string>();
    const regex = /\{\{([^}]+)\}\}/g;
    let match;
    while ((match = regex.exec(content)) !== null) {
      variables.add(match[1].trim());
    }
    return Array.from(variables);
  }

  /**
   * 创建新模板
   */
  async createTemplate(input: {
    name: string;
    channel?: string;
    language?: string;
    content: string;
    enabled?: boolean;
  }): Promise<MessageTemplate> {
    const variables = this.extractVariables(input.content);
    const template = this.templateRepository.create({
      name: input.name,
      channel: String(input.channel || '').trim() || undefined,
      language: String(input.language || '').trim() || undefined,
      content: input.content,
      variables,
      enabled: input.enabled === undefined ? true : Boolean(input.enabled),
    });
    const saved = await this.templateRepository.save(template);
    return this.toInterface(saved);
  }

  /**
   * 获取模板列表
   */
  async listTemplates(filters?: {
    channel?: string;
    language?: string;
    enabled?: boolean;
  }): Promise<MessageTemplate[]> {
    const where: Record<string, unknown> = {};
    if (filters?.channel) where.channel = filters.channel;
    if (filters?.language) where.language = filters.language;
    if (typeof filters?.enabled === 'boolean') where.enabled = filters.enabled;

    const items = await this.templateRepository.find({
      where: Object.keys(where).length ? where : undefined,
      order: { updatedAt: 'DESC' },
    });
    return items.map((item) => this.toInterface(item));
  }

  /**
   * 根据ID获取模板
   */
  async getTemplateById(id: string): Promise<MessageTemplate | undefined> {
    const item = await this.templateRepository.findOne({ where: { id } });
    return item ? this.toInterface(item) : undefined;
  }

  async getTemplateVariables(id: string): Promise<string[]> {
    const item = await this.templateRepository.findOne({ where: { id } });
    if (!item) return [];
    return Array.isArray(item.variables) ? item.variables : [];
  }

  /**
   * 更新模板
   */
  async updateTemplate(
    id: string,
    input: {
      name?: string;
      channel?: string;
      language?: string;
      content?: string;
      enabled?: boolean;
    },
  ): Promise<MessageTemplate | undefined> {
    const template = await this.templateRepository.findOne({ where: { id } });
    if (!template) return undefined;

    if (input.name !== undefined) template.name = input.name;
    if (input.channel !== undefined) {
      template.channel = String(input.channel || '').trim() || undefined;
    }
    if (input.language !== undefined) {
      template.language = String(input.language || '').trim() || undefined;
    }
    if (input.content !== undefined) {
      template.content = input.content;
      template.variables = this.extractVariables(input.content);
    }
    if (input.enabled !== undefined) {
      template.enabled = Boolean(input.enabled);
    }

    const saved = await this.templateRepository.save(template);
    return this.toInterface(saved);
  }

  /**
   * 删除模板
   */
  async deleteTemplate(id: string): Promise<boolean> {
    const result = await this.templateRepository.delete({ id });
    return Boolean(result.affected && result.affected > 0);
  }

  /**
   * 渲染模板
   */
  async renderTemplate(
    templateId: string,
    variables: Record<string, any>,
  ): Promise<string> {
    const template = await this.templateRepository.findOne({
      where: { id: templateId },
    });
    if (!template) {
      throw new NotFoundException(`Template not found: ${templateId}`);
    }

    let rendered = template.content;
    const variableList = Array.isArray(template.variables)
      ? template.variables
      : [];
    variableList.forEach((variable) => {
      const value = variables[variable] || '';
      rendered = rendered.replace(
        new RegExp(`\{\{${variable}\}\}`, 'g'),
        value,
      );
    });

    return rendered;
  }

  private toInterface(entity: MessageTemplateEntity): MessageTemplate {
    return {
      id: entity.id,
      name: entity.name,
      channel: entity.channel || undefined,
      language: entity.language || undefined,
      content: entity.content,
      variables: entity.variables || [],
      enabled: entity.enabled,
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
    };
  }

  private async seedTemplates() {
    const existing = await this.templateRepository.count();
    if (existing > 0) return;

    const templates = [
      {
        name: 'shipping_zh',
        channel: 'TIKTOK_SHOP',
        language: 'zh-CN',
        content: '我们正在处理您的物流问题，请提供订单号。',
      },
      {
        name: 'shipping_en',
        channel: 'TIKTOK_SHOP',
        language: 'en-US',
        content: 'We are checking shipping. Please share your order ID.',
      },
      {
        name: 'return_zh',
        channel: 'TIKTOK_SHOP',
        language: 'zh-CN',
        content: '我们可以协助退货，请提供订单号与原因。',
      },
      {
        name: 'return_en',
        channel: 'TIKTOK_SHOP',
        language: 'en-US',
        content: 'We can help with a return. Please share order ID and reason.',
      },
      {
        name: 'order_zh',
        channel: 'TIKTOK_SHOP',
        language: 'zh-CN',
        content: '请提供订单号以便查询订单状态。',
      },
      {
        name: 'order_en',
        channel: 'TIKTOK_SHOP',
        language: 'en-US',
        content: 'Please share your order ID so we can check the status.',
      },
      {
        name: 'price_zh',
        channel: 'TIKTOK_SHOP',
        language: 'zh-CN',
        content: '请告知商品名称，我们会提供报价。',
      },
      {
        name: 'price_en',
        channel: 'TIKTOK_SHOP',
        language: 'en-US',
        content: 'Please share the product name and we will quote the price.',
      },
    ];

    const entities = templates.map((item) => {
      const variables = this.extractVariables(item.content);
      return this.templateRepository.create({
        name: item.name,
        channel: item.channel,
        language: item.language,
        content: item.content,
        variables,
        enabled: true,
      });
    });

    await this.templateRepository.save(entities);
  }
}
