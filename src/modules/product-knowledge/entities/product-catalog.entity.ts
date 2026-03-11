import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ProductKnowledge } from './product-knowledge.entity';

@Entity('product_catalog')
export class ProductCatalog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', nullable: true })
  channel?: string;

  @Column({ type: 'varchar', nullable: true })
  sku?: string;

  @Column({ type: 'varchar', nullable: true })
  category?: string;

  @Column({ default: true })
  enabled: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, unknown>;

  @OneToMany(() => ProductKnowledge, (knowledge) => knowledge.catalog)
  knowledgeItems: ProductKnowledge[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
