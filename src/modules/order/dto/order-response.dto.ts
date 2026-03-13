export class OrderListItemDto {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
  totalAmount: number;
  currency: string;
  channel: string;
  createdAt: Date;
}

export class OrderDetailDto {
  order: Record<string, any>;
  items: Record<string, any>[];
  shipments: Record<string, any>[];
  refunds: Record<string, any>[];
}

export class ShipmentDto {
  carrier?: string;
  trackingNumber?: string;
  status: string;
  shippedAt?: Date | null;
  deliveredAt?: Date | null;
}
