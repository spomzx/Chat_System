import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  TranslationPurpose,
  TranslationRecordStatus,
  TranslationReviewStatus,
} from '../contracts';

@Entity('translation_record')
export class TranslationRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  messageId: string;

  @Column({ type: 'varchar' })
  conversationId: string;

  @Column({ type: 'varchar', nullable: true })
  sourceLanguage?: string;

  @Column({ type: 'varchar' })
  targetLanguage: string;

  @Column({ type: 'text' })
  sourceText: string;

  @Column({ type: 'text' })
  translatedText: string;

  @Column({ type: 'varchar' })
  providerName: string;

  @Column({ type: 'varchar', nullable: true })
  providerModel?: string;

  @Column({ type: 'varchar', default: TranslationPurpose.INBOUND_TO_ZH })
  translationPurpose: string;

  @Column({ type: 'float', nullable: true })
  confidenceScore?: number;

  @Column({ type: 'varchar', default: TranslationRecordStatus.SUCCESS })
  status: string;

  @Column({ type: 'varchar', default: TranslationReviewStatus.PENDING })
  reviewStatus: string;

  @Column({ type: 'varchar', nullable: true })
  reviewedBy?: string;

  @Column({ type: 'text', nullable: true })
  reviewNote?: string;

  @Column({ type: 'integer', nullable: true })
  latencyMs?: number;

  @Column({ type: 'text', nullable: true })
  errorMessage?: string;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;
}
