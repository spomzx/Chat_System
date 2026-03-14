import { Injectable } from '@nestjs/common';
import { SuggestionType } from '../enums/suggestion-type.enum';

@Injectable()
export class OrderReplyTemplateService {
  build(input: {
    orderNumber?: string;
    status?: string;
    shipment?: string | null;
    trackingNumber?: string | null;
    carrier?: string | null;
    matched: boolean;
    reason?: string;
  }): {
    suggestionType: SuggestionType;
    suggestionTextZh: string;
    suggestionConfidence: number;
    reason: string;
  } {
    if (!input.matched) {
      return {
        suggestionType: SuggestionType.ORDER_REPLY,
        suggestionTextZh: '目前还需要您提供订单号或手机号，我们才能继续帮您查询订单和物流信息。',
        suggestionConfidence: 0.9,
        reason: input.reason || 'Generated order reply for insufficient information',
      };
    }

    const statusText = this.mapStatus(input.shipment || input.status || '处理中');
    const orderNumber = String(input.orderNumber || '').trim();
    const trackingNumber = String(input.trackingNumber || '').trim();
    const carrier = String(input.carrier || '').trim();

    const trackingClause = trackingNumber
      ? `物流单号是 ${trackingNumber}`
      : '物流单号目前暂未同步';
    const carrierClause = carrier ? `，承运商为 ${carrier}` : '';

    return {
      suggestionType: SuggestionType.ORDER_REPLY,
      suggestionTextZh: `您的订单 ${orderNumber} 已进入查询结果，目前物流状态为${statusText}${carrierClause}，${trackingClause}。`,
      suggestionConfidence: 0.95,
      reason: 'Generated order reply from matched order result',
    };
  }

  private mapStatus(status: string): string {
    const normalized = String(status || '').trim().toLowerCase();
    if (normalized === 'in_transit') return '运输中';
    if (normalized === 'shipped') return '已发货';
    if (normalized === 'delivered') return '已签收';
    if (normalized === 'pending') return '待处理';
    return status || '处理中';
  }
}
