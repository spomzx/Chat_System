import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('ai_reply_suggestion')
export class AiReplySuggestionEntity {
  @PrimaryGeneratedColumn('increment')
  id!: number;

  @Column({ type: 'varchar' })
  messageId!: string;

  @Column({ type: 'varchar' })
  conversationId!: string;

  @Column({ type: 'varchar' })
  detectedIntent!: string;

  @Column({ type: 'varchar' })
  routeTarget!: string;

  @Column({ type: 'varchar' })
  suggestionType!: string;

  @Column({ type: 'text' })
  suggestionTextZh!: string;

  @Column({ type: 'text', nullable: true })
  suggestionTextUserLang?: string;

  @Column({ type: 'varchar', nullable: true })
  targetLanguage?: string;

  @Column({ type: 'float' })
  suggestionConfidence!: number;

  @Column({ type: 'varchar' })
  generatedBy!: string;

  @Column({ type: 'varchar' })
  reason!: string;

  @Column({ type: 'varchar', nullable: true })
  errorMessage?: string;

  @CreateDateColumn({ type: 'datetime' })
  createdAt!: Date;
}
