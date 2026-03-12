import {
  Entity,
  Column,
  PrimaryColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('conversation')
export class Conversation {
  @PrimaryColumn('varchar')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  channel?: string;

  @Column({ type: 'varchar' })
  storeId: string;

  @Column({ type: 'varchar', nullable: true })
  customerId?: string;

  @Column({ type: 'varchar', nullable: true })
  customerDisplayName?: string;

  @Column({ type: 'varchar', default: 'open' })
  status: string;

  @Column({ type: 'integer', default: 0 })
  priority: number;

  @Column({ type: 'varchar', nullable: true })
  language?: string;

  @Column({ type: 'varchar', nullable: true })
  primaryLanguage?: string;

  @Column({ type: 'varchar', nullable: true })
  lastDetectedLanguage?: string;

  @Column({ type: 'varchar', nullable: true })
  translationProvider?: string;

  @Column({ type: 'varchar', nullable: true, default: 'auto' })
  translationMode?: string;

  @Column({ type: 'text', nullable: true })
  lastMessageText?: string;

  @Column({ type: 'datetime', nullable: true })
  lastMessageAt?: Date;

  @Column({ type: 'text', nullable: true })
  claimedBy: string | null;

  @Column({ type: 'integer', default: 0 })
  unreadCount: number;

  @Column({ type: 'varchar', nullable: true })
  lastReadMessageId: string | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @Column({ type: 'varchar', nullable: true })
  countrySource: string;
}
