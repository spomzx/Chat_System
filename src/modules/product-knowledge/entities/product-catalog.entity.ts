import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ProductKnowledge } from './product-knowledge.entity';
import type { CatalogStatus, CatalogSourceType } from '../interfaces/product-knowledge.interfaces';

@Entity('product_catalog')
export class ProductCatalog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** productName / display name - also referenced as 'name' for AI backward compat */
  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', nullable: true })
  externalProductId?: string;

  @Column({ type: 'varchar', nullable: true })
  channelAccountId?: string;

  /** Legacy channel binding field */
  @Column({ type: 'varchar', nullable: true })
  channel?: string;

  @Column({ type: 'varchar', nullable: true })
  sku?: string;

  @Column({ type: 'varchar', nullable: true })
  slug?: string;

  @Column({ type: 'varchar', nullable: true })
  brand?: string;

  @Column({ type: 'varchar', nullable: true })
  category?: string;

  /** active / draft / archived */
  @Column({ type: 'varchar', default: 'active' })
  status: CatalogStatus;

  @Column({ type: 'varchar', default: 'zh-CN' })
  defaultLanguage: string;

  /** manual / imported / shopify / tiktok */
  @Column({ type: 'varchar', default: 'manual' })
  sourceType: CatalogSourceType;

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
