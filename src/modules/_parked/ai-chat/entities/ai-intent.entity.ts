import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum IntentType {
  GREETING = 'greeting',
  QUESTION = 'question',
  COMPLAINT = 'complaint',
  COMPLIMENT = 'compliment',
  REQUEST = 'request',
  APPOINTMENT = 'appointment',
  ORDER_STATUS = 'order_status',
  PRODUCT_INFO = 'product_info',
  TECHNICAL_SUPPORT = 'technical_support',
  BILLING = 'billing',
  REFUND = 'refund',
  OTHER = 'other',
}

export enum IntentConfidence {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

@Entity('ai_intent')
@Index(['name'], { unique: true })
@Index(['type'])
@Index(['category'])
@Index(['confidenceLevel'])
export class AIIntent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: IntentType,
    default: IntentType.OTHER,
  })
  type: IntentType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string;

  @Column({ type: 'json', nullable: false })
  patterns: string[];

  @Column({ type: 'json', nullable: true })
  responses: {
    default: string;
    variations: string[];
    contextSpecific?: Record<string, string>;
  };

  @Column({ type: 'json', nullable: true })
  slots: {
    name: string;
    type: string;
    required: boolean;
    prompt: string;
    validation?: {
      pattern?: string;
      min?: number;
      max?: number;
      options?: string[];
    };
  }[];

  @Column({ type: 'json', nullable: true })
  actions: {
    type: string;
    target: string;
    parameters?: Record<string, any>;
    conditions?: Record<string, any>;
  }[];

  @Column({
    type: 'simple-enum',
    enum: IntentConfidence,
    default: IntentConfidence.MEDIUM,
  })
  confidenceLevel: IntentConfidence;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0.8 })
  confidenceThreshold: number;

  @Column({ type: 'json', nullable: true })
  metadata: {
    language?: string;
    domain?: string;
    complexity?: string;
    estimatedTime?: number;
  };

  @Column({ type: 'int', default: 0 })
  detectionCount: number;

  @Column({ type: 'int', default: 0 })
  successfulResolutions: number;

  @Column({ type: 'int', default: 0 })
  escalationCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  resolutionRate: number;

  @Column({ type: 'int', default: 0 })
  averageResolutionTime: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  requiresHuman: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'json', nullable: true })
  relatedIntents: string[];

  @Column({ type: 'json', nullable: true })
  fallbackIntents: string[];

  @Column({ type: 'json', nullable: true })
  trainingData: {
    examples: string[];
    validated: boolean;
    validatedBy?: string;
    validatedAt?: Date;
  };

  @Column({ type: 'json', nullable: true })
  accessControl: {
    roles?: string[];
    departments?: string[];
    channels?: string[];
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'datetime', nullable: true })
  lastDetectedAt: Date;

  @Column({ type: 'datetime', nullable: true })
  lastUpdatedAt: Date;

  @Column({ type: 'json', nullable: true })
  customFields: Record<string, any>;
}
