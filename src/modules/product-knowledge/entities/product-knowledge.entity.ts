import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ProductCatalog } from './product-catalog.entity';
import { ProductKnowledgeChunk } from './product-knowledge-chunk.entity';
import type {
  SupportedKnowledgeLanguage,
  KnowledgeType,
} from '../interfaces/product-knowledge.interfaces';

@Entity('product_knowledge')
export class ProductKnowledge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  catalogId: string;

  @ManyToOne(() => ProductCatalog, (catalog) => catalog.knowledgeItems, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'catalogId' })
  catalog: ProductCatalog;

  @Column({ type: 'varchar' })
  languageCode: SupportedKnowledgeLanguage;

  /** Knowledge type: description / faq / material / care / shipping / return_policy / selling_points / usage_scene / fortune_story / gifting_scene / size_info */
  @Column({ type: 'varchar', default: 'description' })
  knowledgeType: KnowledgeType;

  /** v1.4 primary title field */
  @Column({ type: 'text', nullable: true })
  title?: string;

  /** v1.4 primary content field */
  @Column({ type: 'text', nullable: true })
  content?: string;

  /** Stripped plaintext for search / future embedding preprocessing */
  @Column({ type: 'text', nullable: true })
  plainTextContent?: string;

  /** Backward compat: AI reads question/answer. Mirrors title/content. */
  @Column({ type: 'text' })
  question: string;

  @Column({ type: 'text' })
  answer: string;

  @Column({ type: 'simple-json', nullable: true })
  tags?: string[];

  /** Higher priority = returned first in search results */
  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ default: true })
  isActive: boolean;

  /** Kept for backward compat with existing AI/service code */
  @Column({ default: true })
  enabled: boolean;

  /** manual / imported / ai_generated */
  @Column({ type: 'varchar', default: 'manual' })
  sourceType: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @OneToMany(() => ProductKnowledgeChunk, (chunk) => chunk.knowledge, {
    cascade: false,
  })
  chunks: ProductKnowledgeChunk[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
