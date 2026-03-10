import { Entity, Column, PrimaryColumn, CreateDateColumn } from 'typeorm';

export enum MessageType {
  IN = 'IN',
  OUT = 'OUT',
}

export enum MessageStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
}

export enum MessageDirection {
  IN = 'IN',
  OUT = 'OUT',
}

export enum MessageSenderRole {
  USER = 'user',
  AGENT = 'agent',
  AI = 'ai',
  SYSTEM = 'system',
}

@Entity('message')
export class Message {
  @PrimaryColumn('varchar')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  externalMessageId?: string;

  @Column({ type: 'varchar' })
  text: string;

  @Column({ type: 'varchar' })
  type: string;

  @Column({ type: 'varchar' })
  channel: string;

  @Column({ type: 'varchar', nullable: true })
  storeId?: string;

  @Column({ type: 'varchar', nullable: true })
  customerId?: string;

  @Column({ type: 'varchar', nullable: true })
  direction?: string;

  @Column({ type: 'varchar', nullable: true })
  senderRole?: string;

  @Column({ type: 'varchar', nullable: true })
  language?: string;

  @Column({ type: 'varchar', default: MessageStatus.PENDING })
  status: string;

  @Column({ type: 'varchar', nullable: true })
  errorMessage?: string;

  @Column({ type: 'simple-json', nullable: true })
  rawPayload?: Record<string, any>;

  @Column({ type: 'datetime', nullable: true })
  sentAt?: Date;

  @Column({ type: 'datetime', nullable: true })
  receivedAt?: Date;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @Column({ type: 'varchar' })
  conversationId: string;
}
