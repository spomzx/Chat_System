import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToMany,
  JoinTable,
  OneToMany,
} from 'typeorm';
import { AgentSkill } from './agent-skill.entity';
import { AgentAssignment } from './agent-assignment.entity';
import { AgentPerformance } from './agent-performance.entity';

export enum AgentStatus {
  ONLINE = 'online',
  OFFLINE = 'offline',
  BUSY = 'busy',
  AWAY = 'away',
  TRAINING = 'training',
}

export enum AgentRole {
  AGENT = 'agent',
  SUPERVISOR = 'supervisor',
  ADMIN = 'admin',
  SYSTEM = 'system',
}

export enum AgentType {
  HUMAN = 'human',
  AI = 'ai',
  HYBRID = 'hybrid',
}

@Entity('agent')
@Index(['username'], { unique: true })
@Index(['email'], { unique: true })
@Index(['status'])
@Index(['type'])
@Index(['role'])
@Index(['isActive'])
export class Agent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  username: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  displayName: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatar: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: AgentStatus.OFFLINE,
  })
  status: AgentStatus;

  @Column({
    type: 'varchar',
    length: 20,
    default: AgentRole.AGENT,
  })
  role: AgentRole;

  @Column({
    type: 'varchar',
    length: 20,
    default: AgentType.HUMAN,
  })
  type: AgentType;

  @Column({ type: 'int', default: 0 })
  maxConcurrentConversations: number;

  @Column({ type: 'int', default: 0 })
  currentConversations: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'varchar', length: 50, nullable: true })
  timezone: string;

  @Column({ type: 'varchar', length: 10, nullable: true, default: 'zh-CN' })
  preferredLanguage: string;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'datetime', nullable: true })
  lastSeenAt: Date;

  @Column({ type: 'datetime', nullable: true })
  lastActiveAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToMany(() => AgentSkill, (skill) => skill.agents, { cascade: true })
  @JoinTable({
    name: 'agent_skill_mapping',
    joinColumn: { name: 'agent_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'skill_id', referencedColumnName: 'id' },
  })
  skills: AgentSkill[];

  @OneToMany(() => AgentAssignment, (assignment) => assignment.agent)
  assignments: AgentAssignment[];

  @OneToMany(() => AgentPerformance, (performance) => performance.agent)
  performances: AgentPerformance[];
}