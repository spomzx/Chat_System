import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity()
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  orderId: string;

  @Column({ nullable: true })
  refundId?: string;

  @Column()
  storeId: string;

  @Column()
  customerId: string;

  @Column()
  totalAmount: number;

  @Column({ nullable: true })
  refundAmount?: number;

  @Column()
  status: string;

  @Column({ nullable: true })
  refundType?: string;

  @Column({ nullable: true })
  refundReason?: string;

  @Column({ nullable: true })
  orderStatus?: string;

  @Column({ nullable: true })
  latestStatus?: string;

  @Column({ type: 'datetime', nullable: true })
  latestStatusAt?: Date;

  @Column({ nullable: true })
  currency?: string;

  @Column({ nullable: true })
  country?: string;

  @Column({ type: 'simple-json', nullable: true })
  items: any;

  @Column({ type: 'simple-json', nullable: true })
  shippingInfo: any;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}