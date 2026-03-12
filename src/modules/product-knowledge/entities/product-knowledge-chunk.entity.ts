import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ProductKnowledge } from './product-knowledge.entity';
import type { SupportedKnowledgeLanguage } from '../interfaces/product-knowledge.interfaces';

@Entity('product_knowledge_chunk')
export class ProductKnowledgeChunk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  knowledgeId: string;

  @ManyToOne(() => ProductKnowledge, (knowledge) => knowledge.chunks, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'knowledgeId' })
  knowledge: ProductKnowledge;

  @Column({ type: 'varchar' })
  languageCode: SupportedKnowledgeLanguage;

  @Column({ type: 'int' })
  chunkIndex: number;

  @Column({ type: 'text' })
  content: string;

  /** Extracted keywords for lightweight search without full-text index */
  @Column({ type: 'simple-json', nullable: true })
  keywords?: string[];

  @Column({ type: 'int', default: 0 })
  tokenCount: number;

  @Column({ type: 'varchar', nullable: true })
  embeddingModel?: string;

  /**
   * Future: replace with pgvector type once vector DB is available.
   * Currently stores float[] as JSON for forward compatibility.
   */
  @Column({ type: 'simple-json', nullable: true })
  embedding?: number[];

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
