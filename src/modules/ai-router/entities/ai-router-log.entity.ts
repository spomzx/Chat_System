import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('ai_router_log')
export class AiRouterLog {
  @PrimaryGeneratedColumn('increment')
  id!: number;

  @Column({ type: 'varchar' })
  messageId!: string;

  @Column({ type: 'varchar' })
  conversationId!: string;

  @Column({ type: 'varchar', nullable: true })
  detectedIntent?: string;

  @Column({ type: 'float', nullable: true })
  confidenceScore?: number;

  @Column({ type: 'varchar', nullable: true })
  routeTarget?: string;

  @Column({ type: 'varchar', nullable: true })
  toolName?: string;

  @Column({ type: 'text', nullable: true })
  toolInputJson?: string;

  @Column({ type: 'text', nullable: true })
  toolResultJson?: string;

  @Column({ type: 'boolean', default: false })
  fallbackToHuman!: boolean;

  @Column({ type: 'varchar', nullable: true })
  reason?: string;

  @Column({ type: 'varchar', nullable: true })
  errorMessage?: string;

  @Column({ type: 'integer', nullable: true })
  contextSize?: number;

  @CreateDateColumn({ type: 'datetime' })
  createdAt!: Date;
}
