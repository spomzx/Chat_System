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

@Entity('message')
export class Message {
  @PrimaryColumn('varchar')
  id: string;

  @Column({ type: 'varchar' })
  text: string;

  @Column({ type: 'varchar' })
  type: string;

  @Column({ type: 'varchar' })
  channel: string;

  @Column({ type: 'varchar', default: MessageStatus.PENDING })
  status: string;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @Column({ type: 'varchar' })
  conversationId: string;
}