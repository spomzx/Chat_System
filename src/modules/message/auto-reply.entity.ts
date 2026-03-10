import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('auto_reply')
export class AutoReply {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', nullable: true })
  keyword?: string;

  @Column({ type: 'varchar', nullable: true })
  matchPattern?: string;

  @Column({ type: 'text', nullable: true })
  replyText?: string;

  @Column({ type: 'varchar', nullable: true })
  channel?: string;

  @Column({ type: 'varchar', nullable: true })
  language?: string;

  @Column({ type: 'varchar', nullable: true })
  intent?: string;

  @Column({ type: 'varchar', default: 'template' })
  actionType: string;

  @Column({ type: 'varchar', nullable: true })
  templateId?: string;

  @Column({ default: '默认分组' })
  groupName: string;

  @Column({ type: 'simple-json', nullable: true })
  sites: string[];

  @Column({ default: true })
  enabled: boolean;

  @Column({ default: 0 })
  priority: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
