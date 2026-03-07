import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, CreateDateColumn } from 'typeorm';
import { Conversation } from '../conversation/conversation.entity';

export enum MessageType {
  IN = 'IN',
  OUT = 'OUT',
}

export enum MessageStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
}

@Entity()
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  text: string;

  @Column()
  type: string;

  @Column()
  channel: string;

  @Column({ default: MessageStatus.PENDING })
  status: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => Conversation, conversation => conversation.messages)
  conversation: Conversation;

  @Column()
  conversationId: string;
}