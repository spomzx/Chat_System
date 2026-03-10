import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { RabbitMQConfig } from './rabbitmq.config';

export interface QueueOptions {
  durable?: boolean;
  exclusive?: boolean;
  autoDelete?: boolean;
  arguments?: any;
}

export interface ExchangeOptions {
  type: 'direct' | 'fanout' | 'topic' | 'headers';
  durable?: boolean;
  autoDelete?: boolean;
  internal?: boolean;
  arguments?: any;
}

export interface PublishOptions {
  exchange?: string;
  routingKey?: string;
  mandatory?: boolean;
  persistent?: boolean;
  contentType?: string;
  contentEncoding?: string;
  headers?: Record<string, any>;
  expiration?: string;
  messageId?: string;
  timestamp?: number;
  type?: string;
  userId?: string;
  appId?: string;
}

export interface ConsumeOptions {
  noAck?: boolean;
  consumerTag?: string;
  exclusive?: boolean;
  priority?: number;
  arguments?: any;
}

@Injectable()
export class RabbitMQService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMQService.name);
  private connection: any = null;
  private channel: amqp.Channel | null = null;
  private isConnected = false;
  private reconnectAttempts = 0;
  private readonly config: RabbitMQConfig;

  constructor(private configService: ConfigService) {
    this.config = this.configService.get<RabbitMQConfig>('rabbitmq')!;
  }

  async onModuleInit() {
    try {
      await this.connect();
    } catch (error) {
      this.logger.warn('RabbitMQ connection failed, continuing without RabbitMQ support');
      // 不抛出错误，让服务器继续启动
    }
  }

  async onModuleDestroy() {
    await this.disconnect();
  }

  private async connect(): Promise<void> {
    try {
      const { host, port, username, password, vhost } = this.config;
      const connectionUrl = `amqp://${username}:${password}@${host}:${port}/${vhost}`;

      this.logger.log(`Connecting to RabbitMQ at ${host}:${port}...`);

      this.connection = await amqp.connect(connectionUrl);
      this.channel = await (this.connection as any).createChannel();

      // 设置预取计数
      await this.channel!.prefetch(this.config.prefetchCount);

      this.isConnected = true;
      this.reconnectAttempts = 0;

      this.logger.log('Successfully connected to RabbitMQ');

      // 设置连接错误处理
      (this.connection as any).on('error', (error: any) => {
        this.logger.error('RabbitMQ connection error:', error);
        this.isConnected = false;
        this.scheduleReconnect();
      });

      (this.connection as any).on('close', () => {
        this.logger.warn('RabbitMQ connection closed');
        this.isConnected = false;
        this.scheduleReconnect();
      });
    } catch (error) {
      this.logger.error('Failed to connect to RabbitMQ:', error);
      this.isConnected = false;
      this.scheduleReconnect();
      throw error;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.config.maxRetries) {
      this.logger.error(
        `Max reconnection attempts (${this.config.maxRetries}) reached`,
      );
      return;
    }

    this.reconnectAttempts++;
    const delay = this.config.reconnectDelay * this.reconnectAttempts;

    this.logger.log(
      `Scheduling reconnection attempt ${this.reconnectAttempts} in ${delay}ms`,
    );

    setTimeout(async () => {
      try {
        await this.connect();
      } catch (error) {
        this.logger.error(
          `Reconnection attempt ${this.reconnectAttempts} failed:`,
          error,
        );
      }
    }, delay);
  }

  private async disconnect(): Promise<void> {
    try {
      if (this.channel) {
        await this.channel.close();
        this.channel = null;
      }

      if (this.connection) {
        await (this.connection as any).close();
        this.connection = null;
      }

      this.isConnected = false;
      this.logger.log('Disconnected from RabbitMQ');
    } catch (error) {
      this.logger.error('Error disconnecting from RabbitMQ:', error);
    }
  }

  async assertQueue(
    queue: string,
    options: QueueOptions = {},
  ): Promise<amqp.Replies.AssertQueue> {
    this.ensureConnected();

    const defaultOptions: QueueOptions = {
      durable: true,
      exclusive: false,
      autoDelete: false,
      arguments: {},
    };

    const mergedOptions = { ...defaultOptions, ...options };

    return this.channel!.assertQueue(queue, mergedOptions);
  }

  async assertExchange(
    exchange: string,
    type: ExchangeOptions['type'],
    options: Omit<ExchangeOptions, 'type'> = {},
  ): Promise<amqp.Replies.AssertExchange> {
    this.ensureConnected();

    const defaultOptions: Omit<ExchangeOptions, 'type'> = {
      durable: true,
      autoDelete: false,
      internal: false,
      arguments: {},
    };

    const mergedOptions = { ...defaultOptions, ...options };

    return this.channel!.assertExchange(exchange, type, mergedOptions);
  }

  async bindQueue(
    queue: string,
    exchange: string,
    routingKey: string,
    args?: any,
  ): Promise<amqp.Replies.Empty> {
    this.ensureConnected();
    return this.channel!.bindQueue(queue, exchange, routingKey, args);
  }

  async publish(
    exchange: string,
    routingKey: string,
    content: Buffer | string | object,
    options: PublishOptions = {},
  ): Promise<boolean> {
    this.ensureConnected();

    let buffer: Buffer;
    if (Buffer.isBuffer(content)) {
      buffer = content;
    } else if (typeof content === 'string') {
      buffer = Buffer.from(content);
    } else {
      buffer = Buffer.from(JSON.stringify(content));
    }

    const defaultOptions: PublishOptions = {
      persistent: true,
      contentType: 'application/json',
      timestamp: Date.now(),
    };

    const mergedOptions = { ...defaultOptions, ...options };

    return this.channel!.publish(exchange, routingKey, buffer, mergedOptions);
  }

  async sendToQueue(
    queue: string,
    content: Buffer | string | object,
    options: PublishOptions = {},
  ): Promise<boolean> {
    this.ensureConnected();

    let buffer: Buffer;
    if (Buffer.isBuffer(content)) {
      buffer = content;
    } else if (typeof content === 'string') {
      buffer = Buffer.from(content);
    } else {
      buffer = Buffer.from(JSON.stringify(content));
    }

    const defaultOptions: PublishOptions = {
      persistent: true,
      contentType: 'application/json',
      timestamp: Date.now(),
    };

    const mergedOptions = { ...defaultOptions, ...options };

    return this.channel!.sendToQueue(queue, buffer, mergedOptions);
  }

  async consume(
    queue: string,
    onMessage: (msg: amqp.ConsumeMessage | null) => void,
    options: ConsumeOptions = {},
  ): Promise<amqp.Replies.Consume> {
    this.ensureConnected();

    const defaultOptions: ConsumeOptions = {
      noAck: false,
    };

    const mergedOptions = { ...defaultOptions, ...options };

    return this.channel!.consume(queue, onMessage, mergedOptions);
  }

  async ack(message: amqp.Message): Promise<void> {
    this.ensureConnected();
    this.channel!.ack(message);
  }

  async nack(
    message: amqp.Message,
    allUpTo?: boolean,
    requeue?: boolean,
  ): Promise<void> {
    this.ensureConnected();
    this.channel!.nack(message, allUpTo, requeue);
  }

  async reject(message: amqp.Message, requeue?: boolean): Promise<void> {
    this.ensureConnected();
    this.channel!.reject(message, requeue);
  }

  async get(
    queue: string,
    options: { noAck?: boolean } = {},
  ): Promise<amqp.GetMessage | false> {
    this.ensureConnected();
    return this.channel!.get(queue, options);
  }

  async purgeQueue(queue: string): Promise<amqp.Replies.PurgeQueue> {
    this.ensureConnected();
    return this.channel!.purgeQueue(queue);
  }

  async deleteQueue(
    queue: string,
    options: { ifUnused?: boolean; ifEmpty?: boolean } = {},
  ): Promise<amqp.Replies.DeleteQueue> {
    this.ensureConnected();
    return this.channel!.deleteQueue(queue, options);
  }

  async deleteExchange(
    exchange: string,
    options: { ifUnused?: boolean } = {},
  ): Promise<any> {
    this.ensureConnected();
    return this.channel!.deleteExchange(exchange, options);
  }

  async checkQueue(queue: string): Promise<amqp.Replies.AssertQueue> {
    this.ensureConnected();
    return this.channel!.checkQueue(queue);
  }

  async checkExchange(exchange: string): Promise<amqp.Replies.Empty> {
    this.ensureConnected();
    return this.channel!.checkExchange(exchange);
  }

  isReady(): boolean {
    return this.isConnected && this.channel !== null;
  }

  getChannel(): amqp.Channel | null {
    return this.channel;
  }

  getConnection(): amqp.Connection | null {
    return this.connection;
  }

  private ensureConnected(): void {
    if (!this.isConnected || !this.channel) {
      throw new Error('RabbitMQ is not connected');
    }
  }

  // 便捷方法：发布事件
  async publishEvent(
    eventType: string,
    data: any,
    routingKey = '',
  ): Promise<boolean> {
    const exchange = 'events';

    // 确保事件交换器存在
    await this.assertExchange(exchange, 'topic', {
      durable: true,
    });

    return this.publish(exchange, routingKey || eventType, {
      type: eventType,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  // 便捷方法：发送任务
  async sendTask(taskType: string, data: any, queue: string): Promise<boolean> {
    // 确保队列存在
    await this.assertQueue(queue, {
      durable: true,
    });

    return this.sendToQueue(queue, {
      type: taskType,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  // 便捷方法：订阅事件
  async subscribeToEvent(
    eventType: string,
    queue: string,
    onEvent: (data: any, eventType: string) => Promise<void>,
    routingKey = '',
  ): Promise<string> {
    const exchange = 'events';

    // 确保事件交换器存在
    await this.assertExchange(exchange, 'topic', {
      durable: true,
    });

    // 确保队列存在
    await this.assertQueue(queue, {
      durable: true,
      exclusive: false,
      autoDelete: false,
    });

    // 绑定队列到交换器
    await this.bindQueue(queue, exchange, routingKey || eventType);

    // 开始消费
    const { consumerTag } = await this.consume(queue, async (msg) => {
      if (msg) {
        try {
          const content = JSON.parse(msg.content.toString());
          await onEvent(content.data, content.type);
          await this.ack(msg);
        } catch (error) {
          this.logger.error(`Error processing event ${eventType}:`, error);
          await this.nack(msg, false, true); // 重新入队
        }
      }
    });

    return consumerTag;
  }

  // 便捷方法：处理任务
  async processTasks(
    queue: string,
    onTask: (data: any, taskType: string) => Promise<void>,
    concurrency = 1,
  ): Promise<string> {
    // 确保队列存在
    await this.assertQueue(queue, {
      durable: true,
    });

    // 设置预取计数以控制并发
    await this.channel!.prefetch(concurrency);

    // 开始消费
    const { consumerTag } = await this.consume(queue, async (msg) => {
      if (msg) {
        try {
          const content = JSON.parse(msg.content.toString());
          await onTask(content.data, content.type);
          await this.ack(msg);
        } catch (error) {
          this.logger.error(`Error processing task in queue ${queue}:`, error);
          await this.nack(msg, false, true); // 重新入队
        }
      }
    });

    return consumerTag;
  }
}
