import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('safety_log')
export class SafetyLog {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ type: 'varchar', nullable: true })
  conversationId?: string;

  @Column({ type: 'varchar', nullable: true })
  messageId?: string;

  @Column({ type: 'varchar', nullable: true })
  detectedIntent?: string;

  /** SAFE | SUGGEST_ONLY | HUMAN_REQUIRED | AUTO_REPLY_BLOCKED */
  @Column({ type: 'varchar' })
  safetyDecision: string;

  /** COMPLAINT | REFUND | LEGAL | PRICE | ABUSE | NONE */
  @Column({ type: 'varchar' })
  ruleType: string;

  @Column({ type: 'text', nullable: true })
  matchedKeywords?: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ type: 'text', nullable: true })
  rawText?: string;

  /** low | medium | high */
  @Column({ type: 'varchar', default: 'low' })
  riskLevel: string;

  @CreateDateColumn()
  createdAt: Date;
}
