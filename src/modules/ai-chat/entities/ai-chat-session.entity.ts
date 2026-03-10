import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AIChatSessionStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum AIChatSessionType {
  CUSTOMER_SERVICE = 'customer_service',
  SALES_ASSISTANT = 'sales_assistant',
  TECHNICAL_SUPPORT = 'technical_support',
  GENERAL = 'general',
}

@Entity('ai_chat_session')
@Index(['conversationId'])
@Index(['userId'])
@Index(['status'])
@Index(['createdAt'])
export class AIChatSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  conversationId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userId: string;

  @Column({ type: 'varchar', length: 50, nullable: false })
  channel: string;

  @Column({
    type: 'simple-enum',
    enum: AIChatSessionStatus,
    default: AIChatSessionStatus.ACTIVE,
  })
  status: AIChatSessionStatus;

  @Column({
    type: 'simple-enum',
    enum: AIChatSessionType,
    default: AIChatSessionType.CUSTOMER_SERVICE,
  })
  type: AIChatSessionType;

  @Column({ type: 'varchar', length: 50, nullable: true })
  aiProvider: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  aiModel: string;

  @Column({ type: 'json', nullable: true })
  context: {
    systemPrompt?: string;
    temperature?: number;
    maxTokens?: number;
    topP?: number;
    frequencyPenalty?: number;
    presencePenalty?: number;
  };

  @Column({ type: 'json', nullable: true })
  metadata: {
    language?: string;
    sentiment?: string;
    intent?: string;
    confidence?: number;
    slots?: Record<string, any>;
    skillsUsed?: string[];
    knowledgeBaseIds?: string[];
  };

  @Column({ type: 'int', default: 0 })
  messageCount: number;

  @Column({ type: 'int', default: 0 })
  tokenCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  costEstimate: number;

  @Column({ type: 'int', default: 0 })
  averageResponseTime: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  satisfactionScore: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'datetime', nullable: true })
  lastMessageAt: Date;

  @Column({ type: 'datetime', nullable: true })
  completedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'json', nullable: true })
  customFields: Record<string, any>;
}
