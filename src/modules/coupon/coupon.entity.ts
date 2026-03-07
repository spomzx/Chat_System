import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity()
export class Coupon {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  code: string;

  @Column()
  storeId: string;

  @Column()
  type: string; // fixed_amount, percentage

  @Column('decimal')
  value: number;

  @Column('decimal', { nullable: true })
  minSpend?: number;

  @Column({ nullable: true })
  maxDiscount?: number;

  @Column()
  startDate: Date;

  @Column()
  endDate: Date;

  @Column()
  status: string; // active, expired, disabled

  @Column({ default: 0 })
  usageLimit: number;

  @Column({ default: 0 })
  usedCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
