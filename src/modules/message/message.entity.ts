import { Entity, Column, PrimaryColumn, CreateDateColumn } from 'typeorm';
import { MessageStatus } from '../chat-domain/contracts/message-status.enum';
import { TranslationStatus } from '../translation/contracts';

export { MessageStatus } from '../chat-domain/contracts/message-status.enum';

export enum MessageType {
  IN = 'IN',
  OUT = 'OUT',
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

  @Column({ type: 'text', nullable: true })
  originalContent?: string;

  @Column({ type: 'varchar', nullable: true })
  originalLanguage?: string;

  @Column({ type: 'text', nullable: true })
  displayContentZh?: string;

  @Column({ type: 'text', nullable: true })
  displayContentUserLang?: string;

  @Column({ type: 'varchar', nullable: true })
  translatedTargetLanguage?: string;

  @Column({ type: 'varchar', nullable: true })
  translationProvider?: string;

  @Column({ type: 'varchar', default: TranslationStatus.PENDING })
  translationStatus: string;

  @Column({ type: 'float', nullable: true })
  translationConfidence?: number;

  @Column({ type: 'boolean', default: false })
  isTranslationChecked: boolean;

  @Column({ type: 'varchar', default: MessageStatus.PENDING })
  status: string;

  @Column({ type: 'boolean', nullable: true })
  isSentSuccess?: boolean;

  @Column({ type: 'varchar', nullable: true })
  errorMessage?: string;

  @Column({ type: 'simple-json', nullable: true })
  rawPayload?: Record<string, any>;

  @Column({ type: 'datetime', nullable: true })
  sentAt?: Date;

  @Column({ type: 'datetime', nullable: true })
  sendLockUntil?: Date | null;

  @Column({ type: 'datetime', nullable: true })
  receivedAt?: Date;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @Column({ type: 'varchar' })
  conversationId: string;
}
