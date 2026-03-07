import { Entity, Column, PrimaryColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('conversation')
export class Conversation {
  @PrimaryColumn('varchar')
  id: string;

  @Column({ type: 'varchar' })
  storeId: string;

  @Column({ type: 'text', nullable: true })
  claimedBy: string | null;

  @Column({ type: 'integer', default: 0 })
  unreadCount: number;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @Column({ type: 'varchar', nullable: true })
  countrySource: string;
}