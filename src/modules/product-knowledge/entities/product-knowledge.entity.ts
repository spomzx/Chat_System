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
import type { SupportedKnowledgeLanguage } from '../interfaces/product-knowledge.interfaces';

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

  @Column({ type: 'text' })
  question: string;

  @Column({ type: 'text' })
  answer: string;

  @Column({ type: 'simple-json', nullable: true })
  tags?: string[];

  @Column({ default: true })
  enabled: boolean;

  @OneToMany(() => ProductKnowledgeChunk, (chunk) => chunk.knowledge, {
    cascade: false,
  })
  chunks: ProductKnowledgeChunk[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
