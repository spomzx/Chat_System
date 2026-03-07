import { Injectable } from '@nestjs/common';
import { MessageTemplate } from './message.template.interface';

function nowIso() {
  return new Date().toISOString();
}

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
}

@Injectable()
export class MessageTemplateService {
  private templates = new Map<string, MessageTemplate>();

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
  createTemplate(input: {
    name: string;
    content: string;
  }): MessageTemplate {
    const id = uid('template');
    const variables = this.extractVariables(input.content);
    const template: MessageTemplate = {
      id,
      name: input.name,
      content: input.content,
      variables,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.templates.set(id, template);
    return template;
  }

  /**
   * 获取模板列表
   */
  listTemplates(): MessageTemplate[] {
    return Array.from(this.templates.values());
  }

  /**
   * 根据ID获取模板
   */
  getTemplateById(id: string): MessageTemplate | undefined {
    return this.templates.get(id);
  }

  /**
   * 更新模板
   */
  updateTemplate(id: string, input: {
    name?: string;
    content?: string;
  }): MessageTemplate | undefined {
    const template = this.templates.get(id);
    if (!template) return undefined;

    if (input.name) template.name = input.name;
    if (input.content) {
      template.content = input.content;
      template.variables = this.extractVariables(input.content);
    }
    template.updatedAt = nowIso();

    this.templates.set(id, template);
    return template;
  }

  /**
   * 删除模板
   */
  deleteTemplate(id: string): boolean {
    return this.templates.delete(id);
  }

  /**
   * 渲染模板
   */
  renderTemplate(templateId: string, variables: Record<string, any>): string {
    const template = this.templates.get(templateId);
    if (!template) {
      throw new Error(`Template not found: ${templateId}`);
    }

    let rendered = template.content;
    template.variables.forEach(variable => {
      const value = variables[variable] || '';
      rendered = rendered.replace(new RegExp(`\{\{${variable}\}\}`, 'g'), value);
    });

    return rendered;
  }
}