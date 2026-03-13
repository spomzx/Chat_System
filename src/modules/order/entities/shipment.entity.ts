import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { OrderEntity } from './order.entity';

export type ShipmentStatus = 'pending' | 'shipped' | 'in_transit' | 'delivered';

@Entity('shipments')
export class ShipmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  orderId: string;

  @ManyToOne(() => OrderEntity, (o) => o.shipments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: OrderEntity;

  @Column({ nullable: true })
  carrier?: string;

  @Column({ nullable: true })
  trackingNumber?: string;

  @Column({ default: 'pending' })
  status: ShipmentStatus;

  @Column({ type: 'datetime', nullable: true })
  shippedAt?: Date;

  @Column({ type: 'datetime', nullable: true })
  deliveredAt?: Date;

  @CreateDateColumn()
  createdAt: Date;
}
