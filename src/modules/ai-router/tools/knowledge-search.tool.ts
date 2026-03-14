import { Injectable } from '@nestjs/common';
import { ProductKnowledgeService } from '../../product-knowledge/product-knowledge.service';
import { ToolCallResult } from '../interfaces/tool-call-result.interface';
import {
  ConversationContext,
  ContextMessageRole,
} from '../../conversation-context/interfaces/conversation-context.interface';

type KnowledgeItem = {
  id: string;
  productId: string;
  productName: string;
  sku?: string;
  title: string;
  languageCode: string;
  knowledgeType: string;
  content: string;
  score: number;
};

@Injectable()
export class KnowledgeSearchTool {
  constructor(private readonly productKnowledgeService: ProductKnowledgeService) {}

  async execute(input: {
    query: string;
    languageCode?: string;
    context?: ConversationContext;
  }): Promise<ToolCallResult<{ items: KnowledgeItem[]; total: number }>> {
    const query = String(input.query || '').trim();
    if (!query) {
      return {
        matched: false,
        reason: 'Query is empty',
        data: { items: [], total: 0 },
      };
    }

    // 当查询过短（如"那款呢"）时，从上下文 USER 消息补充关键词
    let effectiveQuery = query;
    if (query.length <= 8 && input.context?.messages?.length) {
      const recentUserContent = input.context.messages
        .filter((m) => m.role === ContextMessageRole.USER)
        .slice(-2)
        .map((m) => m.translatedContent || m.content)
        .join(' ')
        .trim();
      if (recentUserContent) {
        effectiveQuery = `${recentUserContent} ${query}`.slice(0, 500).trim();
      }
    }

    const result = await this.productKnowledgeService.searchKnowledgeWithResult({
      query: effectiveQuery,
      languageCode: input.languageCode,
      limit: 5,
      conversationContext: input.context,
    });

    const items: KnowledgeItem[] = result.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      title: item.title,
      languageCode: item.languageCode,
      knowledgeType: item.knowledgeType,
      content: String(item.contentSummary || '').slice(0, 300),
      score: item.score,
    }));

    return {
      matched: items.length > 0,
      reason: items.length > 0 ? 'Knowledge matched' : 'No related product knowledge found',
      data: {
        items,
        total: items.length,
      },
    };
  }
}
