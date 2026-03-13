import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrderEntity } from './entities/order.entity';
import { ShipmentEntity } from './entities/shipment.entity';
import { OrderSearchDto } from './dto/order-search.dto';
import {
  OrderDetailDto,
  OrderListItemDto,
  ShipmentDto,
} from './dto/order-response.dto';

// ─── Unified search terms helper ──────────────────────────────────────────────
function buildLikePattern(term: string): string {
  return `%${term}%`;
}

@Injectable()
export class OrderQueryService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    @InjectRepository(ShipmentEntity)
    private readonly shipmentRepo: Repository<ShipmentEntity>,
  ) {}

  /**
   * Search orders by orderNumber (exact prefix), customerEmail, or customerPhone.
   * The shorthand `query` param matches against all three fields at once.
   */
  async searchOrders(dto: OrderSearchDto): Promise<OrderListItemDto[]> {
    const { query, orderNumber, customerEmail, customerPhone, limit, page } =
      dto;
    const take = limit ?? 20;
    const skip = ((page ?? 1) - 1) * take;

    const qb = this.orderRepo.createQueryBuilder('o').orderBy('o.createdAt', 'DESC').take(take).skip(skip);

    const conditions: string[] = [];
    const params: Record<string, string> = {};

    if (query) {
      const pat = buildLikePattern(query);
      conditions.push(
        '(o.orderNumber LIKE :q OR o.customerEmail LIKE :q OR o.customerPhone LIKE :q)',
      );
      params['q'] = pat;
    }
    if (orderNumber) {
      conditions.push('o.orderNumber LIKE :on');
      params['on'] = buildLikePattern(orderNumber);
    }
    if (customerEmail) {
      conditions.push('o.customerEmail LIKE :email');
      params['email'] = buildLikePattern(customerEmail);
    }
    if (customerPhone) {
      conditions.push('o.customerPhone LIKE :phone');
      params['phone'] = buildLikePattern(customerPhone);
    }

    if (conditions.length > 0) {
      qb.where(conditions.join(' AND '), params);
    }

    const orders = await qb.getMany();

    return orders.map((o: OrderEntity) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      status: o.status,
      totalAmount: Number(o.totalAmount),
      currency: o.currency,
      channel: o.channel,
      createdAt: o.createdAt,
    }));
  }

  /**
   * Return order + items + shipments + refunds in a single response.
   */
  async getOrderDetail(orderId: string): Promise<OrderDetailDto> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      relations: ['orderItems', 'shipments', 'orderRefunds'],
    });

    if (!order) {
      throw new NotFoundException(`Order ${orderId} not found`);
    }

    return {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        channel: order.channel,
        channelOrderId: order.channelOrderId,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
        status: order.status,
        currency: order.currency,
        totalAmount: Number(order.totalAmount),
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      },
      items: (order.orderItems ?? []).map((i: OrderEntity['orderItems'][number]) => ({
        id: i.id,
        productId: i.productId,
        productName: i.productName,
        sku: i.sku,
        quantity: i.quantity,
        price: Number(i.price),
      })),
      shipments: (order.shipments ?? []).map((s: OrderEntity['shipments'][number]) => ({
        id: s.id,
        carrier: s.carrier,
        trackingNumber: s.trackingNumber,
        status: s.status,
        shippedAt: s.shippedAt ?? null,
        deliveredAt: s.deliveredAt ?? null,
      })),
      refunds: (order.orderRefunds ?? []).map((r: OrderEntity['orderRefunds'][number]) => ({
        id: r.id,
        amount: Number(r.amount),
        reason: r.reason,
        status: r.status,
        createdAt: r.createdAt,
      })),
    };
  }

  /**
   * Return the first (latest) shipment for an order.
   * Returns null if no shipment exists.
   */
  async getShipment(orderId: string): Promise<ShipmentDto | null> {
    // Ensure order exists
    const exists = await this.orderRepo.findOne({
      where: { id: orderId },
      select: ['id'],
    });
    if (!exists) {
      throw new NotFoundException(`Order ${orderId} not found`);
    }

    const shipment = await this.shipmentRepo.findOne({
      where: { orderId },
      order: { createdAt: 'DESC' },
    });

    if (!shipment) return null;

    return {
      carrier: shipment.carrier,
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      shippedAt: shipment.shippedAt ?? null,
      deliveredAt: shipment.deliveredAt ?? null,
    };
  }
}
