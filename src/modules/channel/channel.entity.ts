import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity()
@Index(['channelType', 'storeCode'], { unique: true })
export class ChannelBinding {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 32, collation: 'NOCASE' })
  channelType: string;

  @Column({ length: 128 })
  storeName: string;

  @Column({ length: 128, collation: 'NOCASE' })
  storeCode: string;

  @Column({ default: false })
  connected: boolean;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;
}
