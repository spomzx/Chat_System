import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('ai_reply_feedback')
export class AiReplyFeedbackEntity {
  @PrimaryGeneratedColumn('increment')
  id!: number;

  @Column({ type: 'varchar' })
  conversationId!: string;

  @Column({ type: 'varchar' })
  messageId!: string;

  @Column({ type: 'varchar' })
  sourceType!: string;

  @Column({ type: 'varchar' })
  sourceId!: string;

  @Column({ type: 'varchar' })
  feedbackType!: string;

  @Column({ type: 'text', nullable: true })
  originalSuggestionText?: string;

  @Column({ type: 'text', nullable: true })
  finalSentText?: string;

  @Column({ type: 'float', nullable: true })
  diffRatio?: number;

  @Column({ type: 'varchar', nullable: true })
  sourceIntent?: string;

  @Column({ type: 'varchar', default: 'agent' })
  operatorType!: string;

  @Column({ type: 'varchar', nullable: true })
  operatorId?: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @CreateDateColumn({ type: 'datetime' })
  createdAt!: Date;
}