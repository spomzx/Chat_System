/**
 * AI Fallback Service
 *
 * 本文件是系统唯一的 AI 模型接入点。
 *
 * 主要职责：
 * 1. 构建 AI prompt
 * 2. 调用大模型 API（当前为 Qwen）
 * 3. 解析 AI 回复
 * 4. 返回统一 suggestedReply 结构
 *
 * Debug stage 说明：
 * - ai_fallback_invoked: AI fallback 流程开始，记录请求上下文
 * - ai_prompt_built: prompt 构建完成，记录模型与提示词信息
 * - ai_fallback_result: 返回最终结果（包括配置缺失时的安全 fallback）
 * - ai_fallback_error: AI 调用或解析异常
 *
 * 如果未来更换模型：
 * - GPT
 * - Claude
 * - 自建模型
 *
 * 只需要修改本文件的“AI 模型调用区域”。
 */
import { Injectable } from '@nestjs/common';
import { DebugService } from '../../common/debug/debug.service';
import {
  ProductKnowledgeService,
  ProductKnowledgeSnippet,
} from '../product-knowledge/product-knowledge.service';

export type AiFallbackResult = {
  suggestedReply: string;
  confidence: number;
  shouldHandoff: boolean;
  source: 'ai';
};

@Injectable()
export class AiFallbackService {
  constructor(
    private readonly debugService: DebugService,
    private readonly productKnowledgeService: ProductKnowledgeService,
  ) {}

  async generateSuggestedReply(input: {
    channel?: string;
    language?: string;
    text: string;
    conversationId: string;
    customerId?: string;
  }): Promise<AiFallbackResult> {
    // ===== 安全 fallback 区域 =====
    // 如果 AI 调用失败或未配置 API key，则返回默认客服回复
    const fallbackResult: AiFallbackResult = {
      suggestedReply: '谢谢您的消息，我们会尽快跟进。',
      confidence: 0.35,
      shouldHandoff: false,
      source: 'ai',
    };

    this.debugService.log({
      stage: 'ai_fallback_invoked',
      conversationId: input.conversationId,
      messageId: null,
      input: {
        channel: input.channel || null,
        language: input.language || null,
        customerId: input.customerId || null,
      },
      decision: { placeholder: true },
      output: null,
    });

    const apiKey = String(process.env.QWEN_API_KEY || '').trim();
    const baseUrl = String(
      process.env.QWEN_BASE_URL ||
        'https://dashscope.aliyuncs.com/compatible-mode/v1',
    ).trim();
    const model = String(process.env.QWEN_MODEL || 'qwen-plus').trim();

    if (!apiKey) {
      this.debugService.log({
        stage: 'ai_fallback_result',
        conversationId: input.conversationId,
        messageId: null,
        input: null,
        decision: { placeholder: true, reason: 'missing_qwen_config' },
        output: fallbackResult,
      });
      return fallbackResult;
    }

    // ===== AI Prompt 构建区域 =====
    // 这里负责把用户消息转换为 AI prompt
    const knowledgeSnippets = await this.productKnowledgeService.searchKnowledge({
      channel: String(input.channel || '').trim() || undefined,
      languageCode: String(input.language || '').trim() || undefined,
      query: input.text,
      limit: 3,
    });

    // Pipeline hook for future RAG strategy selection.
    await this.getKnowledgeContextForMessage(
      input.text,
      String(input.language || '').trim() || undefined,
      String(input.channel || '').trim() || undefined,
    );

    const prompt = this.buildPrompt(input, knowledgeSnippets);
    this.debugService.log({
      stage: 'ai_prompt_built',
      conversationId: input.conversationId,
      messageId: null,
      input: { channel: input.channel || null, language: input.language || null },
      decision: { model, knowledgeCount: knowledgeSnippets.length },
      output: { prompt },
    });

    try {
      // ===== AI 模型调用区域 =====
      // 当前使用千问兼容 chat/completions 接口，如需替换模型只修改这里。
      const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: prompt.system },
            { role: 'user', content: prompt.user },
          ],
          temperature: 0.3,
        }),
      });

      let raw: any = null;
      try {
        raw = await response.json();
      } catch {
        raw = null;
      }

      if (!response.ok) {
        this.debugService.log({
          stage: 'ai_fallback_error',
          conversationId: input.conversationId,
          messageId: null,
          input: { status: response.status },
          decision: { ok: false },
          output: { raw },
        });
        return fallbackResult;
      }

      // ===== AI 返回解析区域 =====
      // 这里解析 AI 的回复，生成 suggestedReply
      const content = String(
        raw?.choices?.[0]?.message?.content || raw?.output_text || '',
      ).trim();
      const result: AiFallbackResult = {
        suggestedReply: content || fallbackResult.suggestedReply,
        confidence: content ? 0.75 : fallbackResult.confidence,
        shouldHandoff: false,
        source: 'ai',
      };

      this.debugService.log({
        stage: 'ai_fallback_result',
        conversationId: input.conversationId,
        messageId: null,
        input: null,
        decision: { placeholder: false },
        output: result,
      });

      return result;
    } catch (error) {
      this.debugService.log({
        stage: 'ai_fallback_error',
        conversationId: input.conversationId,
        messageId: null,
        input: null,
        decision: { ok: false },
        output: { error: String(error) },
      });
      return fallbackResult;
    }
  }

  async getKnowledgeContextForMessage(
    query: string,
    languageCode?: string,
    channel?: string,
  ): Promise<string> {
    return this.productKnowledgeService.getKnowledgeContextForMessage(
      query,
      languageCode,
      channel,
    );
  }

  private buildPrompt(input: {
    language?: string;
    text: string;
    channel?: string;
  }, snippets: ProductKnowledgeSnippet[]): { system: string; user: string } {
    const language = String(input.language || '').trim();
    const channel = String(input.channel || '').trim();
    const system =
      'You are a TikTok Shop customer support assistant. Keep the reply within 2 sentences and stay polite and practical. ' +
      'Do not fabricate any order details. If information is insufficient, ask the customer to provide order number, product name, or issue details. ' +
      'When product knowledge context is provided, prioritize those facts and avoid adding unsupported details.';

    const knowledgeBlock = snippets.length
      ? snippets
          .map((item, index) => {
            const parts = [
              `#${index + 1}`,
              item.productName ? `Product: ${item.productName}` : null,
              item.sku ? `SKU: ${item.sku}` : null,
              item.category ? `Category: ${item.category}` : null,
              `Q: ${item.question}`,
              `A: ${item.answer}`,
              item.tags?.length ? `Tags: ${item.tags.join(', ')}` : null,
            ].filter(Boolean);
            return parts.join(' | ');
          })
          .join('\n')
      : '';

    const user = [
      channel ? `Channel: ${channel}` : null,
      language ? `Language: ${language}` : null,
      knowledgeBlock ? `Product knowledge:\n${knowledgeBlock}` : null,
      `Customer message: ${input.text}`,
    ]
      .filter(Boolean)
      .join('\n');

    return { system, user };
  }
}
