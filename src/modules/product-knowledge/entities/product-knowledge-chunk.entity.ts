import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ProductKnowledge } from './product-knowledge.entity';

@Entity('product_knowledge_chunk')
export class ProductKnowledgeChunk {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  knowledgeId!: string;

  @ManyToOne(() => ProductKnowledge, (knowledge) => knowledge.chunks, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'knowledgeId' })
  knowledge!: ProductKnowledge;

  @Column({ type: 'int' })
  chunkIndex!: number;

  @Column({ type: 'varchar', default: 'zh-CN' })
  languageCode!: string;

  @Column({ type: 'text', nullable: true })
  chunkText?: string;

  // Legacy non-null column kept for backward-compatible schema.
  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'int', default: 0 })
  tokenCount!: number;

  // Vector search reserve field; can store future embedding vectors.
  @Column({ type: 'simple-json', nullable: true })
  embedding?: number[] | Record<string, unknown> | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt!: Date;
}
