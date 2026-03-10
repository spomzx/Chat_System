import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SkillType {
  INFORMATION_RETRIEVAL = 'information_retrieval',
  CALCULATION = 'calculation',
  SCHEDULING = 'scheduling',
  ORDER_MANAGEMENT = 'order_management',
  TROUBLESHOOTING = 'troubleshooting',
  RECOMMENDATION = 'recommendation',
  TRANSLATION = 'translation',
  SENTIMENT_ANALYSIS = 'sentiment_analysis',
  SUMMARIZATION = 'summarization',
  CODE_GENERATION = 'code_generation',
  CUSTOM = 'custom',
}

export enum SkillExecutionMode {
  SYNC = 'sync',
  ASYNC = 'async',
  BATCH = 'batch',
}

@Entity('ai_skill')
@Index(['name'], { unique: true })
@Index(['type'])
@Index(['category'])
@Index(['isActive'])
export class AISkill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: SkillType,
    default: SkillType.CUSTOM,
  })
  type: SkillType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string;

  @Column({ type: 'json', nullable: false })
  parameters: {
    name: string;
    type: string;
    required: boolean;
    description: string;
    defaultValue?: any;
    validation?: {
      pattern?: string;
      min?: number;
      max?: number;
      options?: string[];
    };
  }[];

  @Column({ type: 'json', nullable: false })
  implementation: {
    type: string;
    endpoint?: string;
    function?: string;
    script?: string;
    config?: Record<string, any>;
  };

  @Column({
    type: 'simple-enum',
    enum: SkillExecutionMode,
    default: SkillExecutionMode.SYNC,
  })
  executionMode: SkillExecutionMode;

  @Column({ type: 'int', default: 5000 })
  timeoutMs: number;

  @Column({ type: 'json', nullable: true })
  capabilities: {
    inputFormats?: string[];
    outputFormats?: string[];
    supportedLanguages?: string[];
    rateLimit?: number;
    concurrentCalls?: number;
  };

  @Column({ type: 'json', nullable: true })
  metadata: {
    version?: string;
    author?: string;
    documentationUrl?: string;
    dependencies?: string[];
    license?: string;
  };

  @Column({ type: 'int', default: 0 })
  executionCount: number;

  @Column({ type: 'int', default: 0 })
  successfulExecutions: number;

  @Column({ type: 'int', default: 0 })
  failedExecutions: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  successRate: number;

  @Column({ type: 'int', default: 0 })
  averageExecutionTime: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'boolean', default: false })
  isBuiltIn: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'json', nullable: true })
  dependencies: string[];

  @Column({ type: 'json', nullable: true })
  prerequisites: {
    skills?: string[];
    permissions?: string[];
    resources?: string[];
  };

  @Column({ type: 'json', nullable: true })
  errorHandling: {
    retryCount: number;
    retryDelay: number;
    fallbackSkill?: string;
    errorMessages?: Record<string, string>;
  };

  @Column({ type: 'json', nullable: true })
  accessControl: {
    roles?: string[];
    departments?: string[];
    channels?: string[];
    aiProviders?: string[];
  };

  @Column({ type: 'json', nullable: true })
  examples: {
    input: Record<string, any>;
    output: any;
    description: string;
  }[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'datetime', nullable: true })
  lastExecutedAt: Date;

  @Column({ type: 'datetime', nullable: true })
  lastUpdatedAt: Date;

  @Column({ type: 'json', nullable: true })
  customFields: Record<string, any>;
}
