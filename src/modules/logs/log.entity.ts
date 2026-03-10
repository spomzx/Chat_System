import { Entity, Column, PrimaryColumn, CreateDateColumn } from 'typeorm';

@Entity('system_log')
export class SystemLog {
  @PrimaryColumn('varchar')
  id: string;

  @Column({ type: 'text', nullable: true })
  username?: string;

  @Column({ type: 'text', nullable: true })
  role?: string;

  @Column({ type: 'text', nullable: true })
  method?: string;

  @Column({ type: 'text', nullable: true })
  path?: string;

  @Column({ type: 'integer', nullable: true })
  statusCode?: number;

  @Column({ type: 'integer', nullable: true })
  durationMs?: number;

  @Column({ type: 'text', nullable: true })
  ip?: string;

  @Column({ type: 'text', nullable: true })
  userAgent?: string;

  @Column({ type: 'text', nullable: true })
  source?: string;

  @Column({ type: 'text', nullable: true })
  message?: string;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @Column({ type: 'text', nullable: true })
  category?: string;

  @Column({ type: 'text', nullable: true })
  actorType?: string;

  @Column({ type: 'text', nullable: true })
  action?: string;

  @Column({ type: 'text', nullable: true })
  step?: string;

  @Column({ type: 'text', nullable: true })
  flowId?: string;

  @Column({ type: 'text', nullable: true })
  conversationId?: string;

  @Column({ type: 'text', nullable: true })
  detail?: string;
}
