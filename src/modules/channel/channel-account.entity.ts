import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('channel_account')
@Index(['channelType', 'externalAccountId'], { unique: true })
export class ChannelAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 32 })
  channelType: string;

  @Column({ type: 'varchar', length: 128 })
  accountName: string;

  @Column({ type: 'varchar', length: 128 })
  externalAccountId: string;

  @Column({ type: 'varchar', length: 128, nullable: true })
  shopId?: string | null;

  @Column({ type: 'varchar', length: 32, default: 'active' })
  status: string;

  @Column({ type: 'text', nullable: true })
  accessToken?: string | null;

  @Column({ type: 'simple-json', nullable: true })
  tokenMetadataJson?: Record<string, unknown> | null;

  @Column({ type: 'simple-json', nullable: true })
  metadataJson?: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;
}
