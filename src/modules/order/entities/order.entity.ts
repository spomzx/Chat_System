import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { OrderItemEntity } from './order-item.entity';
import { ShipmentEntity } from './shipment.entity';
import { RefundEntity } from './refund.entity';

export type OrderStatus =
  | 'pending'
  | 'paid'
  | 'shipped'
  | 'delivered'
  | 'refunded';
export type OrderChannel = 'tiktok' | 'shopify' | 'manual';

@Entity('orders_v15')
export class OrderEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Human-readable order number, e.g. TK10001 */
  @Column({ unique: true })
  orderNumber: string;

  /** Source channel */
  @Column({ default: 'manual' })
  channel: OrderChannel;

  /** Platform original order id */
  @Column({ nullable: true })
  channelOrderId?: string;

  @Column()
  customerName: string;

  @Column({ nullable: true })
  customerEmail?: string;

  @Column({ nullable: true })
  customerPhone?: string;

  @Column({ default: 'pending' })
  status: OrderStatus;

  @Column({ default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  totalAmount: number;

  @OneToMany(() => OrderItemEntity, (item) => item.order, { cascade: true })
  orderItems: OrderItemEntity[];

  @OneToMany(() => ShipmentEntity, (s) => s.order, { cascade: true })
  shipments: ShipmentEntity[];

  @OneToMany(() => RefundEntity, (r) => r.order, { cascade: true })
  orderRefunds: RefundEntity[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
