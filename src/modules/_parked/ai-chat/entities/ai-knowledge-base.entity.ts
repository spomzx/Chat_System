import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum KnowledgeBaseType {
  FAQ = 'faq',
  DOCUMENTATION = 'documentation',
  PRODUCT_INFO = 'product_info',
  POLICY = 'policy',
  TROUBLESHOOTING = 'troubleshooting',
  CUSTOM = 'custom',
}

export enum KnowledgeBaseStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

@Entity('ai_knowledge_base')
@Index(['title'])
@Index(['type'])
@Index(['status'])
@Index(['category'])
@Index(['createdAt'])
export class AIKnowledgeBase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: KnowledgeBaseType,
    default: KnowledgeBaseType.FAQ,
  })
  type: KnowledgeBaseType;

  @Column({
    type: 'simple-enum',
    enum: KnowledgeBaseStatus,
    default: KnowledgeBaseStatus.PUBLISHED,
  })
  status: KnowledgeBaseStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string;

  @Column({ type: 'json', nullable: true })
  tags: string[];

  @Column({ type: 'text', nullable: false })
  content: string;

  @Column({ type: 'json', nullable: true })
  metadata: {
    source?: string;
    author?: string;
    version?: string;
    language?: string;
    relevanceScore?: number;
    lastVerified?: Date;
  };

  @Column({ type: 'json', nullable: true })
  embeddings: {
    provider?: string;
    model?: string;
    vector?: number[];
    dimension?: number;
    indexedAt?: Date;
  };

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'int', default: 0 })
  helpfulCount: number;

  @Column({ type: 'int', default: 0 })
  unhelpfulCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  helpfulnessRate: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'json', nullable: true })
  relatedItems: string[];

  @Column({ type: 'json', nullable: true })
  accessControl: {
    roles?: string[];
    departments?: string[];
    channels?: string[];
  };

  @Column({ type: 'datetime', nullable: true })
  publishedAt: Date;

  @Column({ type: 'datetime', nullable: true })
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'datetime', nullable: true })
  lastUsedAt: Date;

  @Column({ type: 'json', nullable: true })
  customFields: Record<string, any>;
}
