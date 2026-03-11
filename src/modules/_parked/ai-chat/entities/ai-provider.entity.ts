import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AIProviderType {
  OPENAI = 'openai',
  AZURE_OPENAI = 'azure_openai',
  GOOGLE_GEMINI = 'google_gemini',
  ANTHROPIC_CLAUDE = 'anthropic_claude',
  COHERE = 'cohere',
  HUGGINGFACE = 'huggingface',
  CUSTOM = 'custom',
}

export enum AIProviderStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  TESTING = 'testing',
  ERROR = 'error',
}

@Entity('ai_provider')
@Index(['name'], { unique: true })
@Index(['type'])
@Index(['status'])
@Index(['priority'])
export class AIProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  name: string;

  @Column({
    type: 'simple-enum',
    enum: AIProviderType,
    default: AIProviderType.OPENAI,
  })
  type: AIProviderType;

  @Column({
    type: 'simple-enum',
    enum: AIProviderStatus,
    default: AIProviderStatus.ACTIVE,
  })
  status: AIProviderStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  baseUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  apiKey: string;

  @Column({ type: 'json', nullable: true })
  models: string[];

  @Column({ type: 'varchar', length: 100, nullable: true })
  defaultModel: string;

  @Column({ type: 'json', nullable: true })
  capabilities: {
    chatCompletion: boolean;
    functionCalling: boolean;
    streaming: boolean;
    vision: boolean;
    audio: boolean;
    embeddings: boolean;
  };

  @Column({ type: 'json', nullable: true })
  limits: {
    maxTokens: number;
    rateLimit: number;
    requestsPerMinute: number;
    tokensPerMinute: number;
  };

  @Column({ type: 'json', nullable: true })
  pricing: {
    inputCostPer1K: number;
    outputCostPer1K: number;
    currency: string;
  };

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'int', default: 0 })
  totalRequests: number;

  @Column({ type: 'int', default: 0 })
  successfulRequests: number;

  @Column({ type: 'int', default: 0 })
  failedRequests: number;

  @Column({ type: 'int', default: 0 })
  totalTokens: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  totalCost: number;

  @Column({ type: 'int', default: 0 })
  averageLatency: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  successRate: number;

  @Column({ type: 'boolean', default: true })
  isEnabled: boolean;

  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'json', nullable: true })
  config: {
    timeout?: number;
    maxRetries?: number;
    temperature?: number;
    topP?: number;
    frequencyPenalty?: number;
    presencePenalty?: number;
  };

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'datetime', nullable: true })
  lastUsedAt: Date;

  @Column({ type: 'datetime', nullable: true })
  lastTestedAt: Date;
}
