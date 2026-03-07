import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity()
export class Analytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  source: string;

  @Column()
  ip: string;

  @Column()
  userAgent: string;

  @Column()
  url: string;

  @CreateDateColumn()
  createdAt: Date;
}