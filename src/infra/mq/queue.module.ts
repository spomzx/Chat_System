import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { QueueConfigService } from './queue.config';
import { QueueService } from './queue.service';

/**
 * Queue Module - 队列基础设施模块
 * 提供 Redis + BullMQ 队列服务
 */
@Module({
  imports: [ConfigModule],
  providers: [QueueConfigService, QueueService],
  exports: [QueueConfigService, QueueService],
})
export class QueueModule {}
