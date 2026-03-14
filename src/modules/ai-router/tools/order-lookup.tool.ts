import { Injectable } from '@nestjs/common';
import { OrderQueryService } from '../../order/order-query.service';
import { ToolCallResult } from '../interfaces/tool-call-result.interface';
import { ConversationContext } from '../../conversation-context/interfaces/conversation-context.interface';

type OrderLookupData = {
  orderNumber?: string;
  customerName?: string;
  status?: string;
  shipment?: string | null;
  trackingNumber?: string | null;
  carrier?: string | null;
  candidates?: Array<{ orderNumber: string; customerName: string; status: string }>;
};

@Injectable()
export class OrderLookupTool {
  constructor(private readonly orderQueryService: OrderQueryService) {}

  async execute(input: { query: string; context?: ConversationContext }): Promise<ToolCallResult<OrderLookupData>> {
    const query = String(input.query || '').trim();
    if (!query) {
      return {
        matched: false,
        reason: 'Query is empty',
      };
    }

    let orderNumber = this.extractOrderNumber(query);
    // 当前消息没有订单号时，从上下文历史中提取（解决"物流呢"场景）
    if (!orderNumber && input.context?.messages?.length) {
      for (const msg of [...input.context.messages].reverse()) {
        const extracted = this.extractOrderNumber(
          `${msg.content} ${msg.translatedContent || ''}`
        );
        if (extracted) {
          orderNumber = extracted;
          break;
        }
      }
    }
    const looksLikeGenericOrderQuestion = /订单|发货|物流|tracking|shipment|where is my order|order/i.test(query);

    if (!orderNumber && !looksLikeGenericOrderQuestion) {
      return {
        matched: false,
        reason: 'Query does not look like an order lookup request',
      };
    }

    if (!orderNumber) {
      return {
        matched: false,
        reason: '需要提供订单号或手机号',
      };
    }

    const orders = await this.orderQueryService.searchOrders({
      orderNumber,
      limit: 5,
      page: 1,
    });

    if (!orders.length) {
      return {
        matched: false,
        reason: 'No order found for the provided order number',
      };
    }

    if (orders.length > 1) {
      return {
        matched: false,
        reason: 'Found multiple orders, need more information',
        data: {
          candidates: orders.map((order) => ({
            orderNumber: order.orderNumber,
            customerName: order.customerName,
            status: order.status,
          })),
        },
      };
    }

    const order = orders[0];
    const detail = await this.orderQueryService.getOrderDetail(order.id);
    const latestShipment = detail.shipments.length > 0 ? detail.shipments[0] : null;

    return {
      matched: true,
      reason: 'Order matched by order number',
      data: {
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        status: order.status,
        shipment: latestShipment?.status ?? null,
        trackingNumber: latestShipment?.trackingNumber ?? null,
        carrier: latestShipment?.carrier ?? null,
      },
    };
  }

  private extractOrderNumber(text: string): string | null {
    const match = text.match(/\bTK\d{4,}\b/i);
    return match ? match[0].toUpperCase() : null;
  }
}
