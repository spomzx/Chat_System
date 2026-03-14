import { Column, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('auto_reply_config')
export class AutoReplyConfig {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ type: 'varchar', unique: true })
  configKey: string;

  @Column({ type: 'text' })
  configValue: string;

  @Column({ type: 'varchar', nullable: true })
  description?: string;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;
}
