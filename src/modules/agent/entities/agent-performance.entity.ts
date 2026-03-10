import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Agent } from './agent.entity';

export enum PerformancePeriod {
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
}

@Entity('agent_performance')
@Index(['agentId', 'period', 'periodStart'])
@Index(['period', 'periodStart'])
export class AgentPerformance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: false })
  agentId: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: PerformancePeriod.DAILY,
  })
  period: PerformancePeriod;

  @Column({ type: 'datetime', nullable: false })
  periodStart: Date;

  @Column({ type: 'datetime', nullable: false })
  periodEnd: Date;

  // 对话统计
  @Column({ type: 'int', default: 0 })
  totalConversations: number;

  @Column({ type: 'int', default: 0 })
  completedConversations: number;

  @Column({ type: 'int', default: 0 })
  rejectedConversations: number;

  @Column({ type: 'int', default: 0 })
  timeoutConversations: number;

  @Column({ type: 'int', default: 0 })
  transferredConversations: number;

  // 时间统计（毫秒）
  @Column({ type: 'int', default: 0 })
  totalResponseTimeMs: number;

  @Column({ type: 'int', default: 0 })
  avgResponseTimeMs: number;

  @Column({ type: 'int', default: 0 })
  totalResolutionTimeMs: number;

  @Column({ type: 'int', default: 0 })
  avgResolutionTimeMs: number;

  @Column({ type: 'int', default: 0 })
  totalOnlineTimeMs: number;

  @Column({ type: 'int', default: 0 })
  totalBusyTimeMs: number;

  // 质量指标
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  satisfactionScore: number;

  @Column({ type: 'int', default: 0 })
  satisfactionCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  resolutionRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  firstContactResolutionRate: number;

  // 消息统计
  @Column({ type: 'int', default: 0 })
  totalMessagesSent: number;

  @Column({ type: 'int', default: 0 })
  totalMessagesReceived: number;

  @Column({ type: 'int', default: 0 })
  avgMessagesPerConversation: number;

  // 技能使用统计
  @Column({ type: 'json', nullable: true })
  skillUsage: Record<string, number>;

  @Column({ type: 'json', nullable: true })
  channelStats: Record<string, any>;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Agent, (agent) => agent.performances, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agentId' })
  agent: Agent;
}