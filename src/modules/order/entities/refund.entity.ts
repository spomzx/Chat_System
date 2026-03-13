import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { OrderEntity } from './order.entity';

export type RefundStatus = 'pending' | 'approved' | 'rejected' | 'completed';

@Entity('refunds')
export class RefundEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  orderId: string;

  @ManyToOne(() => OrderEntity, (o) => o.orderRefunds, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: OrderEntity;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  amount: number;

  @Column({ nullable: true })
  reason?: string;

  @Column({ default: 'pending' })
  status: RefundStatus;

  @CreateDateColumn()
  createdAt: Date;
}
