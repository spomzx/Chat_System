import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('auto_reply_log')
export class AutoReplyLog {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ type: 'varchar' })
  conversationId: string;

  @Column({ type: 'varchar' })
  messageId: string;

  @Column({ type: 'varchar' })
  intent: string;

  @Column({ type: 'varchar', nullable: true })
  toolName?: string;

  @Column({ type: 'text', nullable: true })
  replyText?: string;

  @Column({ type: 'varchar', nullable: true })
  replyLanguage?: string;

  @Column({ type: 'float' })
  confidenceScore: number;

  /** ALLOW | BLOCK | HUMAN_REQUIRED */
  @Column({ type: 'varchar' })
  policyDecision: string;

  @Column({ type: 'boolean', default: false })
  sent: boolean;

  /** 渠道返回的外部消息 ID（mock 模式为 mock_xxx，真实模式为 TikTok messageId） */
  @Column({ type: 'varchar', nullable: true })
  externalMessageId?: string;

  /** 发送提供商标识：mock | tiktok | shopify */
  @Column({ type: 'varchar', nullable: true })
  provider?: string;

  /** 发送失败时的错误信息 */
  @Column({ type: 'text', nullable: true })
  errorMessage?: string;

  /** 实际发送时间（sent=true 时写入） */
  @Column({ type: 'datetime', nullable: true })
  sentAt?: Date;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;
}
