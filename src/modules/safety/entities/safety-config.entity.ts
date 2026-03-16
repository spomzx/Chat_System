import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('safety_config')
export class SafetyConfig {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Column({ type: 'varchar', unique: true })
  configKey: string;

  @Column({ type: 'text' })
  configValue: string;

  @Column({ type: 'varchar', nullable: true })
  description?: string;

  @UpdateDateColumn()
  updatedAt: Date;
}
