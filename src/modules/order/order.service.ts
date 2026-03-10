import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from './order.entity';

type OrderQuery = {
  storeId?: string;
  status?: string;
  orderStatus?: string;
  keyword?: string;
  minAmount?: number;
  maxAmount?: number;
  startDate?: string;
  endDate?: string;
  limit?: number;
};

type OrderWithLogistics = Order & {
  logisticsStatus: string;
  logisticsUpdatedAt: string | null;
  logisticsChannel: string;
  logisticsSource: string;
  logisticsDataSource: string;
  channelSatisfaction: string | null;
  channelSatisfactionUpdatedAt: string | null;
  channelSatisfactionSource: string;
  channelSatisfactionPath: string;
};

@Injectable()
export class OrderService {
  private readonly satisfactionShippingFieldPriority = [
    'tiktokSatisfaction',
    'tiktokSatisfactionScore',
    'tiktokCustomerSatisfaction',
    'tiktok_csat',
    'tiktok_csat_score',
    'customer_satisfaction_score',
    'service_satisfaction_score',
    'csat_score',
    'customerSatisfaction',
    'serviceSatisfaction',
    'satisfactionScore',
    'satisfaction',
    'csat',
    'rating',
    'feedbackScore',
  ];

  private readonly satisfactionOrderFieldPriority = [
    'tiktokSatisfaction',
    'tiktokSatisfactionScore',
    'channelSatisfaction',
    'satisfactionScore',
    'satisfaction',
  ];

  private readonly satisfactionUpdatedAtFieldPriority = [
    'tiktokSatisfactionUpdatedAt',
    'tiktok_csat_updated_at',
    'csat_updated_at',
    'satisfaction_updated_at',
    'satisfactionUpdatedAt',
    'feedbackUpdatedAt',
    'ratingUpdatedAt',
  ];

  private readonly satisfactionSourceFieldPriority = [
    'tiktokSatisfactionSource',
    'tiktok_satisfaction_source',
    'satisfactionSource',
    'feedbackSource',
  ];

  private readonly satisfactionPathFieldPriority = ['satisfactionPath'];

  constructor(
    @InjectRepository(Order)
    private orderRepository: Repository<Order>,
  ) {}

  async createOrder(orderData: Partial<Order>): Promise<Order> {
    const order = this.orderRepository.create(orderData);
    return await this.orderRepository.save(order);
  }

  private normalizeChannelName(raw: string): string {
    const value = String(raw || '')
      .trim()
      .toLowerCase();
    if (!value) return 'UNKNOWN';
    if (value.includes('tiktok')) return 'TIKTOK';
    if (value.includes('shopify')) return 'SHOPIFY';
    if (value.includes('shopee')) return 'SHOPEE';
    if (value.includes('lazada')) return 'LAZADA';
    if (value.includes('facebook') || value === 'fb') return 'FACEBOOK';
    if (value.includes('instagram') || value === 'ig') return 'INSTAGRAM';
    if (value.includes('whatsapp') || value === 'wa') return 'WHATSAPP';
    if (value.includes('google')) return 'GOOGLE';
    return value.toUpperCase();
  }

  private toPlainObject(value: unknown): Record<string, any> {
    if (!value || typeof value !== 'object') return {};
    return value as Record<string, any>;
  }

  private pickFirstNonEmpty(values: Array<unknown>): string {
    for (const value of values) {
      const text = String(value ?? '').trim();
      if (text) return text;
    }
    return '';
  }

  private pickFirstFromObjectByKeys(
    source: Record<string, any>,
    keys: string[],
  ): unknown {
    for (const key of keys) {
      const value = source?.[key];
      if (value === null || value === undefined) continue;
      if (String(value).trim() === '') continue;
      return value;
    }
    return undefined;
  }

  private resolveLogistics(order: Order): OrderWithLogistics {
    const anyOrder = order as any;
    const shippingInfo = this.toPlainObject(order.shippingInfo);

    const rawChannel = this.pickFirstNonEmpty([
      shippingInfo.channel,
      shippingInfo.platform,
      shippingInfo.source,
      shippingInfo.provider,
    ]);
    const logisticsChannel = this.normalizeChannelName(rawChannel);

    const logisticsStatus = this.pickFirstNonEmpty([
      shippingInfo.logisticsStatus,
      shippingInfo.trackingStatus,
      shippingInfo.shippingStatus,
      shippingInfo.deliveryStatus,
      shippingInfo.fulfillmentStatus,
      shippingInfo.latestStatus,
      shippingInfo.status,
      shippingInfo.state,
      order.latestStatus,
      order.orderStatus,
      order.status,
      '--',
    ]);

    const logisticsUpdatedAtRaw = this.pickFirstNonEmpty([
      shippingInfo.latestStatusAt,
      shippingInfo.statusUpdatedAt,
      shippingInfo.lastUpdatedAt,
      order.latestStatusAt ? new Date(order.latestStatusAt).toISOString() : '',
      order.updatedAt ? new Date(order.updatedAt).toISOString() : '',
    ]);

    const logisticsSource = this.pickFirstNonEmpty([
      shippingInfo.logisticsSource,
      shippingInfo.sourceName,
      shippingInfo.source,
      logisticsChannel !== 'UNKNOWN' ? `${logisticsChannel}渠道物流接口` : '',
      '渠道物流接口',
    ]);

    const logisticsDataSource = this.pickFirstNonEmpty([
      shippingInfo.sourcePath,
      'shippingInfo.logisticsStatus -> latestStatus -> orderStatus',
    ]);

    const shippingSatisfactionRaw = this.pickFirstFromObjectByKeys(
      shippingInfo,
      this.satisfactionShippingFieldPriority,
    );
    const orderSatisfactionRaw = this.pickFirstFromObjectByKeys(
      anyOrder,
      this.satisfactionOrderFieldPriority,
    );
    const channelSatisfactionRaw =
      shippingSatisfactionRaw ?? orderSatisfactionRaw;

    const channelSatisfaction =
      channelSatisfactionRaw === undefined
        ? null
        : String(channelSatisfactionRaw).trim();

    const channelSatisfactionUpdatedAtRaw = this.pickFirstNonEmpty([
      this.pickFirstFromObjectByKeys(
        shippingInfo,
        this.satisfactionUpdatedAtFieldPriority,
      ),
      order.latestStatusAt ? new Date(order.latestStatusAt).toISOString() : '',
      order.updatedAt ? new Date(order.updatedAt).toISOString() : '',
    ]);

    const channelSatisfactionSource = this.pickFirstNonEmpty([
      this.pickFirstFromObjectByKeys(
        shippingInfo,
        this.satisfactionSourceFieldPriority,
      ),
      logisticsChannel !== 'UNKNOWN' ? `${logisticsChannel}渠道满意度接口` : '',
      '渠道满意度接口',
    ]);

    const channelSatisfactionPath = this.pickFirstNonEmpty([
      this.pickFirstFromObjectByKeys(
        shippingInfo,
        this.satisfactionPathFieldPriority,
      ),
      `shippingInfo.${this.satisfactionShippingFieldPriority.join(' | ')}`,
    ]);

    return {
      ...order,
      logisticsStatus,
      logisticsUpdatedAt: logisticsUpdatedAtRaw || null,
      logisticsChannel,
      logisticsSource,
      logisticsDataSource,
      channelSatisfaction,
      channelSatisfactionUpdatedAt: channelSatisfactionUpdatedAtRaw || null,
      channelSatisfactionSource,
      channelSatisfactionPath,
    };
  }

  async getOrders(query: OrderQuery): Promise<OrderWithLogistics[]> {
    const qb = this.orderRepository.createQueryBuilder('order');

    if (query.storeId) {
      qb.andWhere('order.storeId = :storeId', { storeId: query.storeId });
    }

    if (query.status) {
      qb.andWhere('order.status = :status', { status: query.status });
    }

    if (query.orderStatus) {
      qb.andWhere('order.orderStatus = :orderStatus', {
        orderStatus: query.orderStatus,
      });
    }

    if (query.keyword) {
      qb.andWhere(
        '(order.orderId LIKE :keyword OR order.refundId LIKE :keyword OR order.customerId LIKE :keyword)',
        {
          keyword: `%${query.keyword}%`,
        },
      );
    }

    if (
      typeof query.minAmount === 'number' &&
      Number.isFinite(query.minAmount)
    ) {
      qb.andWhere(
        'COALESCE(order.refundAmount, order.totalAmount, 0) >= :minAmount',
        { minAmount: query.minAmount },
      );
    }

    if (
      typeof query.maxAmount === 'number' &&
      Number.isFinite(query.maxAmount)
    ) {
      qb.andWhere(
        'COALESCE(order.refundAmount, order.totalAmount, 0) <= :maxAmount',
        { maxAmount: query.maxAmount },
      );
    }

    if (query.startDate) {
      qb.andWhere('order.createdAt >= :startDate', {
        startDate: query.startDate,
      });
    }

    if (query.endDate) {
      qb.andWhere('order.createdAt <= :endDate', { endDate: query.endDate });
    }

    const limit = Number.isFinite(query.limit)
      ? Math.max(1, Math.min(Number(query.limit), 100))
      : 20;

    const orders = await qb
      .orderBy('order.updatedAt', 'DESC')
      .addOrderBy('order.createdAt', 'DESC')
      .limit(limit)
      .getMany();

    return orders.map((order) => this.resolveLogistics(order));
  }

  async getOrderById(id: string): Promise<OrderWithLogistics | null> {
    const order = await this.orderRepository.findOne({ where: { id } });
    if (!order) return null;
    return this.resolveLogistics(order);
  }

  async updateOrderStatus(id: string, status: string): Promise<Order | null> {
    const order = await this.orderRepository.findOne({ where: { id } });
    if (order) {
      order.status = status;
      return await this.orderRepository.save(order);
    }
    return null;
  }

  async deleteOrder(id: string): Promise<boolean> {
    const result = await this.orderRepository.delete(id);
    return (result.affected || 0) > 0;
  }
}
