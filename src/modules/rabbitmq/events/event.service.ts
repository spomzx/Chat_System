import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RabbitMQService } from '../rabbitmq.service';

export interface UserCreatedEvent {
  userId: string;
  username: string;
  email: string;
  createdAt: string;
}

export interface MessageSentEvent {
  messageId: string;
  conversationId: string;
  senderId: string;
  content: string;
  timestamp: string;
}

export interface ConversationCreatedEvent {
  conversationId: string;
  storeId: string;
  customerId: string;
  createdAt: string;
}

@Injectable()
export class EventService implements OnModuleInit {
  private readonly logger = new Logger(EventService.name);
  private consumerTags: string[] = [];

  constructor(private readonly rabbitMQService: RabbitMQService) {}

  async onModuleInit() {
    // 等待RabbitMQ连接
    setTimeout(async () => {
      await this.setupEventConsumers();
    }, 3000);
  }

  private async setupEventConsumers(): Promise<void> {
    try {
      // 订阅用户创建事件
      const userCreatedTag = await this.rabbitMQService.subscribeToEvent(
        'user.created',
        'user-created-queue',
        this.handleUserCreated.bind(this),
      );
      this.consumerTags.push(userCreatedTag);
      this.logger.log('Subscribed to user.created events');

      // 订阅消息发送事件
      const messageSentTag = await this.rabbitMQService.subscribeToEvent(
        'message.sent',
        'message-sent-queue',
        this.handleMessageSent.bind(this),
      );
      this.consumerTags.push(messageSentTag);
      this.logger.log('Subscribed to message.sent events');

      // 订阅对话创建事件
      const conversationCreatedTag =
        await this.rabbitMQService.subscribeToEvent(
          'conversation.created',
          'conversation-created-queue',
          this.handleConversationCreated.bind(this),
        );
      this.consumerTags.push(conversationCreatedTag);
      this.logger.log('Subscribed to conversation.created events');
    } catch (error) {
      this.logger.error('Failed to setup event consumers:', error);
    }
  }

  // 发布用户创建事件
  async publishUserCreated(event: UserCreatedEvent): Promise<boolean> {
    try {
      const result = await this.rabbitMQService.publishEvent(
        'user.created',
        event,
      );
      this.logger.log(`Published user.created event for user ${event.userId}`);
      return result;
    } catch (error) {
      this.logger.error('Failed to publish user.created event:', error);
      return false;
    }
  }

  // 发布消息发送事件
  async publishMessageSent(event: MessageSentEvent): Promise<boolean> {
    try {
      const result = await this.rabbitMQService.publishEvent(
        'message.sent',
        event,
      );
      this.logger.log(
        `Published message.sent event for message ${event.messageId}`,
      );
      return result;
    } catch (error) {
      this.logger.error('Failed to publish message.sent event:', error);
      return false;
    }
  }

  // 发布对话创建事件
  async publishConversationCreated(
    event: ConversationCreatedEvent,
  ): Promise<boolean> {
    try {
      const result = await this.rabbitMQService.publishEvent(
        'conversation.created',
        event,
      );
      this.logger.log(
        `Published conversation.created event for conversation ${event.conversationId}`,
      );
      return result;
    } catch (error) {
      this.logger.error('Failed to publish conversation.created event:', error);
      return false;
    }
  }

  // 处理用户创建事件
  private async handleUserCreated(
    data: UserCreatedEvent,
    eventType: string,
  ): Promise<void> {
    this.logger.log(`Processing ${eventType} event for user ${data.userId}`);

    // 这里可以添加业务逻辑，例如：
    // 1. 发送欢迎邮件
    // 2. 创建用户分析记录
    // 3. 更新用户统计
    // 4. 发送通知给管理员

    this.logger.log(
      `User ${data.username} (${data.userId}) created at ${data.createdAt}`,
    );

    // 模拟一些处理逻辑
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  // 处理消息发送事件
  private async handleMessageSent(
    data: MessageSentEvent,
    eventType: string,
  ): Promise<void> {
    this.logger.log(
      `Processing ${eventType} event for message ${data.messageId}`,
    );

    // 这里可以添加业务逻辑，例如：
    // 1. 更新对话最后消息时间
    // 2. 发送推送通知
    // 3. 记录消息分析
    // 4. 触发自动回复

    this.logger.log(
      `Message ${data.messageId} sent in conversation ${data.conversationId}`,
    );

    // 模拟一些处理逻辑
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  // 处理对话创建事件
  private async handleConversationCreated(
    data: ConversationCreatedEvent,
    eventType: string,
  ): Promise<void> {
    this.logger.log(
      `Processing ${eventType} event for conversation ${data.conversationId}`,
    );

    // 这里可以添加业务逻辑，例如：
    // 1. 分配客服
    // 2. 发送欢迎消息
    // 3. 记录对话分析
    // 4. 更新店铺统计

    this.logger.log(
      `Conversation ${data.conversationId} created for store ${data.storeId}`,
    );

    // 模拟一些处理逻辑
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  // 获取所有活跃的消费者标签
  getConsumerTags(): string[] {
    return this.consumerTags;
  }

  // 取消所有订阅
  async unsubscribeAll(): Promise<void> {
    for (const consumerTag of this.consumerTags) {
      try {
        const channel = this.rabbitMQService.getChannel();
        if (channel) {
          await channel.cancel(consumerTag);
          this.logger.log(`Cancelled consumer ${consumerTag}`);
        }
      } catch (error) {
        this.logger.error(`Failed to cancel consumer ${consumerTag}:`, error);
      }
    }
    this.consumerTags = [];
  }
}
