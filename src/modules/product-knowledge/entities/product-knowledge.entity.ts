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
import { Product } from './product.entity';
import { ProductKnowledgeChunk } from './product-knowledge-chunk.entity';
import { ProductKnowledgeType } from '../enums/product-knowledge-type.enum';

@Entity('product_knowledge')
export class ProductKnowledge {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  productId!: string;

  @Column({ type: 'uuid', nullable: true })
  catalogId?: string;

  @ManyToOne(() => Product, (product) => product.knowledgeItems, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'productId' })
  product!: Product;

  @Column({ type: 'varchar', default: 'zh-CN' })
  languageCode!: string;

  @Column({ type: 'varchar', default: ProductKnowledgeType.DESCRIPTION })
  knowledgeType!: string;

  @Column({ type: 'varchar' })
  title!: string;

  @Column({ type: 'text' })
  content!: string;

  // Legacy required fields kept for backward-compatible schema.
  @Column({ type: 'text', default: '' })
  question!: string;

  @Column({ type: 'text', default: '' })
  answer!: string;

  @Column({ type: 'int', default: 100 })
  priority!: number;

  @OneToMany(() => ProductKnowledgeChunk, (chunk) => chunk.knowledge, {
    cascade: false,
  })
  chunks!: ProductKnowledgeChunk[];

  @CreateDateColumn({ type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt!: Date;
}
