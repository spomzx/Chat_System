import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity()
export class AutoReply {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  keyword: string;

  @Column()
  matchPattern: string;

  @Column()
  replyText: string;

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
