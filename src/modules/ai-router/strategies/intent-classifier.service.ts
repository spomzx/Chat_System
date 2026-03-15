import { Injectable } from '@nestjs/common';
import { IntentType } from '../enums/intent-type.enum';
import {
  ConversationContext,
  ContextMessageRole,
} from '../../conversation-context/interfaces/conversation-context.interface';

export interface IntentClassificationResult {
  intent: IntentType;
  confidenceScore: number;
  reason: string;
}

@Injectable()
export class IntentClassifierService {
  private readonly strongOrderSignals = [
    '订单',
    '发货',
    '物流',
    '快递',
    '运单',
    'tracking',
    'shipment',
    'order',
  ];

  private readonly productKeywords = [
    '手链',
    '材质',
    '尺寸',
    '大小',
    '尺码',
    '长度',
    '宽度',
    '直径',
    '周长',
    '多大',
    '多长',
    '掉色',
    '送礼',
    '适合',
    '商品',
    '款式',
    '质量',
    '保养',
    '刻字',
    '定制',
    'shipping policy',
    'bracelet',
    'jade',
    'material',
    'size',
    'sizing',
    'dimension',
    'dimensions',
    'length',
    'width',
    'diameter',
    'circumference',
    'gift',
    'product',
    'engraving',
    'custom',
  ];

  private readonly orderKeywords = [
    '订单',
    '发货',
    '物流',
    '快递',
    '运单',
    '单号',
    '到哪里',
    '查询',
    'tracking',
    'shipment',
    'where is my order',
    'order',
  ];

  private readonly humanKeywords = [
    '投诉',
    '人工',
    '客服',
    '转人工',
    '经理',
    'complaint',
    'human agent',
    'manual support',
  ];

  classify(
    messageZh: string,
    originalMessage?: string,
    context?: ConversationContext,
  ): IntentClassificationResult {
    const zh = String(messageZh || '').toLowerCase();
    const original = String(originalMessage || '').toLowerCase();

    // 将历史 USER 消息的中文内容合并，用于处理代词指代（如"那多久到"需依赖上下文推断意图）
    const contextText = context?.messages?.length
      ? context.messages
          .filter((m) => m.role === ContextMessageRole.USER)
          .map((m) => (m.translatedContent || m.content).toLowerCase())
          .join(' ')
          .trim()
      : '';

    const merged = `${zh} ${original} ${contextText}`.trim();

    const hasOrderNumber = this.extractOrderNumber(merged) !== null;
    const productScore = this.countKeywordHits(merged, this.productKeywords);
    const orderScore = this.countKeywordHits(merged, this.orderKeywords) + (hasOrderNumber ? 4 : 0);
    const humanScore = this.countKeywordHits(merged, this.humanKeywords);
    const strongOrderScore = this.countKeywordHits(merged, this.strongOrderSignals);

    if (humanScore >= 1 && humanScore >= productScore && humanScore >= orderScore) {
      return {
        intent: IntentType.HUMAN_AGENT,
        confidenceScore: 0.92,
        reason: 'Matched human-agent keywords',
      };
    }

    if (hasOrderNumber || orderScore >= Math.max(2, productScore + 1)) {
      return {
        intent: IntentType.ORDER_QUERY,
        confidenceScore: hasOrderNumber ? 0.95 : 0.88,
        reason: hasOrderNumber
          ? 'Detected order number pattern'
          : 'Matched order-query keywords',
      };
    }

    if (strongOrderScore >= 1 && productScore === 0) {
      return {
        intent: IntentType.ORDER_QUERY,
        confidenceScore: 0.74,
        reason: 'Matched generic order-service keywords',
      };
    }

    if (productScore >= 1) {
      return {
        intent: IntentType.PRODUCT_KNOWLEDGE,
        confidenceScore: productScore >= 2 ? 0.9 : 0.78,
        reason: 'Matched product-knowledge keywords',
      };
    }

    return {
      intent: IntentType.HUMAN_AGENT,
      confidenceScore: 0.4,
      reason: 'No strong intent signal, fallback to human agent',
    };
  }

  extractOrderNumber(text: string): string | null {
    const match = text.match(/\bTK\d{4,}\b/i);
    return match ? match[0].toUpperCase() : null;
  }

  private countKeywordHits(text: string, keywords: string[]): number {
    if (!text) return 0;
    return keywords.reduce((hits, keyword) => {
      if (!keyword) return hits;
      return text.includes(keyword.toLowerCase()) ? hits + 1 : hits;
    }, 0);
  }
}
