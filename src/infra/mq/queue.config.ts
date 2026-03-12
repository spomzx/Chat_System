import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConnectionOptions } from 'bullmq';

/**
 * Queue Configuration Service
 * 封装 Redis 和 BullMQ 连接配置
 */
@Injectable()
export class QueueConfigService {
  private readonly logger = new Logger(QueueConfigService.name);

  constructor(private readonly configService: ConfigService) {
    this.validateRedisConfig();
  }

  /**
   * 获取 Redis 连接配置
   */
  getRedisConnection(): ConnectionOptions {
    const host = this.configService.get<string>('REDIS_HOST');
    const port = this.configService.get<number>('REDIS_PORT');
    const password = this.configService.get<string>('REDIS_PASSWORD');
    const db = this.configService.get<number>('REDIS_DB');
    const tls = this.configService.get<boolean>('REDIS_TLS');

    const connection: ConnectionOptions = {
      host,
      port,
      db,
      ...(password && { password }),
      ...(tls && { tls: { rejectUnauthorized: false } }),
      maxRetriesPerRequest: null, // BullMQ 推荐配置
      enableReadyCheck: false, // BullMQ 推荐配置
    };

    this.logger.debug(
      `Redis connection config: host=${host}, port=${port}, db=${db}, tls=${tls}`,
    );
    return connection;
  }

  /**
   * 验证 Redis 配置
   */
  private validateRedisConfig(): void {
    const host = this.configService.get<string>('REDIS_HOST');
    const port = this.configService.get<number>('REDIS_PORT');

    if (!host || !port) {
      this.logger.error(
        'REDIS_HOST and REDIS_PORT must be configured',
      );
      throw new Error(
        'REDIS_HOST and REDIS_PORT are required for queue infrastructure',
      );
    }

    if (port < 1 || port > 65535) {
      throw new Error(`Invalid REDIS_PORT: ${port}`);
    }

    this.logger.log('Redis configuration validated successfully');
  }

  /**
   * 检查队列功能是否启用
   */
  isTranslationQueueEnabled(): boolean {
    return this.configService.get<boolean>('FEATURE_TRANSLATION_QUEUE') ?? false;
  }

  isMessageSendQueueEnabled(): boolean {
    return this.configService.get<boolean>('FEATURE_SEND_QUEUE') ?? false;
  }

  isLocalQueueMode(): boolean {
    return this.configService.get<boolean>('QUEUE_LOCAL_MODE') ?? false;
  }
}
