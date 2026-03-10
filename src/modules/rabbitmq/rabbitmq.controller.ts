import { Controller, Get, Post, Body, Query, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { RabbitMQService } from './rabbitmq.service';
import {
  EventService,
  UserCreatedEvent,
  MessageSentEvent,
  ConversationCreatedEvent,
} from './events/event.service';
import {
  TaskService,
  EmailTask,
  AnalyticsTask,
  ExportTask,
} from './tasks/task.service';

@ApiTags('rabbitmq')
@Controller({ path: 'rabbitmq', version: '1' })
export class RabbitMQController {
  private readonly logger = new Logger(RabbitMQController.name);

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly eventService: EventService,
    private readonly taskService: TaskService,
  ) {}

  @Get('health')
  @ApiOperation({
    summary: '检查RabbitMQ连接状态',
    description: '检查RabbitMQ服务是否正常连接',
  })
  @ApiResponse({ status: 200, description: '返回连接状态' })
  async checkHealth() {
    const isReady = this.rabbitMQService.isReady();
    const channel = this.rabbitMQService.getChannel();
    const connection = this.rabbitMQService.getConnection();

    return {
      connected: isReady,
      channel: channel ? 'available' : 'unavailable',
      connection: connection ? 'available' : 'unavailable',
      timestamp: new Date().toISOString(),
    };
  }

  @Post('events/user-created')
  @ApiOperation({
    summary: '发布用户创建事件',
    description: '模拟发布用户创建事件到消息队列',
  })
  @ApiResponse({ status: 201, description: '事件发布成功' })
  async publishUserCreatedEvent(@Body() eventData: Partial<UserCreatedEvent>) {
    const event: UserCreatedEvent = {
      userId: eventData.userId || `user_${Date.now()}`,
      username: eventData.username || 'test_user',
      email: eventData.email || 'test@example.com',
      createdAt: eventData.createdAt || new Date().toISOString(),
    };

    const result = await this.eventService.publishUserCreated(event);

    return {
      success: result,
      event,
      message: result ? '用户创建事件发布成功' : '用户创建事件发布失败',
      timestamp: new Date().toISOString(),
    };
  }

  @Post('events/message-sent')
  @ApiOperation({
    summary: '发布消息发送事件',
    description: '模拟发布消息发送事件到消息队列',
  })
  @ApiResponse({ status: 201, description: '事件发布成功' })
  async publishMessageSentEvent(@Body() eventData: Partial<MessageSentEvent>) {
    const event: MessageSentEvent = {
      messageId: eventData.messageId || `msg_${Date.now()}`,
      conversationId: eventData.conversationId || `conv_${Date.now()}`,
      senderId: eventData.senderId || `user_${Date.now()}`,
      content: eventData.content || '这是一条测试消息',
      timestamp: eventData.timestamp || new Date().toISOString(),
    };

    const result = await this.eventService.publishMessageSent(event);

    return {
      success: result,
      event,
      message: result ? '消息发送事件发布成功' : '消息发送事件发布失败',
      timestamp: new Date().toISOString(),
    };
  }

  @Post('tasks/email')
  @ApiOperation({
    summary: '发送邮件任务',
    description: '发送邮件处理任务到消息队列',
  })
  @ApiResponse({ status: 201, description: '任务发送成功' })
  async sendEmailTask(@Body() taskData: Partial<EmailTask>) {
    const task: EmailTask = {
      taskId:
        taskData.taskId ||
        `email_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: taskData.type || 'welcome_email',
      to: taskData.to || 'test@example.com',
      subject: taskData.subject || '测试邮件',
      body: taskData.body || '这是一封测试邮件',
      data: taskData.data || {},
    };

    const result = await this.taskService.sendEmailTask(task);

    return {
      success: result,
      task,
      message: result ? '邮件任务发送成功' : '邮件任务发送失败',
      timestamp: new Date().toISOString(),
    };
  }

  @Post('tasks/analytics')
  @ApiOperation({
    summary: '发送分析任务',
    description: '发送数据分析任务到消息队列',
  })
  @ApiResponse({ status: 201, description: '任务发送成功' })
  async sendAnalyticsTask(@Body() taskData: Partial<AnalyticsTask>) {
    const task: AnalyticsTask = {
      taskId:
        taskData.taskId ||
        `analytics_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: taskData.type || 'user_analytics',
      data: taskData.data || { sample: 'data' },
      timestamp: taskData.timestamp || new Date().toISOString(),
    };

    const result = await this.taskService.sendAnalyticsTask(task);

    return {
      success: result,
      task,
      message: result ? '分析任务发送成功' : '分析任务发送失败',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('queues')
  @ApiOperation({
    summary: '获取队列信息',
    description: '获取消息队列的队列信息和统计',
  })
  @ApiQuery({
    name: 'queue',
    required: false,
    description: '指定队列名称，不指定则返回所有队列',
  })
  @ApiResponse({ status: 200, description: '返回队列信息' })
  async getQueueInfo(@Query('queue') queue?: string) {
    try {
      const channel = this.rabbitMQService.getChannel();
      if (!channel) {
        return {
          error: 'RabbitMQ channel not available',
          timestamp: new Date().toISOString(),
        };
      }

      // 定义要检查的队列列表
      const queues = queue
        ? [queue]
        : [
            'user-created-queue',
            'message-sent-queue',
            'conversation-created-queue',
            'email-tasks',
            'analytics-tasks',
            'export-tasks',
          ];

      const queueInfo = [];

      for (const q of queues) {
        try {
          const info = await channel.checkQueue(q);
          queueInfo.push({
            queue: q,
            messageCount: info.messageCount,
            consumerCount: info.consumerCount,
          });
        } catch (error) {
          // 队列可能不存在，跳过
          queueInfo.push({
            queue: q,
            error: 'Queue does not exist or cannot be accessed',
          });
        }
      }

      return {
        queues: queueInfo,
        timestamp: new Date().toISOString(),
      };
    } catch (error: any) {
      this.logger.error('Failed to get queue info:', error);
      return {
        error: 'Failed to get queue information',
        details: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  @Get('consumers')
  @ApiOperation({
    summary: '获取消费者信息',
    description: '获取当前活跃的消费者信息',
  })
  @ApiResponse({ status: 200, description: '返回消费者信息' })
  async getConsumerInfo() {
    const eventConsumers = this.eventService.getConsumerTags();
    const taskConsumers = this.taskService.getConsumerTags();

    return {
      eventConsumers: {
        count: eventConsumers.length,
        tags: eventConsumers,
      },
      taskConsumers: {
        count: taskConsumers.length,
        tags: taskConsumers,
      },
      totalConsumers: eventConsumers.length + taskConsumers.length,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('test/welcome-email')
  @ApiOperation({
    summary: '测试发送欢迎邮件',
    description: '发送测试欢迎邮件任务',
  })
  @ApiQuery({ name: 'email', required: false, description: '收件人邮箱地址' })
  @ApiQuery({ name: 'username', required: false, description: '用户名' })
  async testWelcomeEmail(
    @Query('email') email = 'test@example.com',
    @Query('username') username = '测试用户',
  ) {
    const userId = `test_user_${Date.now()}`;
    const result = await this.taskService.sendWelcomeEmailTask(
      userId,
      username,
      email,
    );

    return {
      success: result,
      message: result ? '欢迎邮件任务已发送' : '发送欢迎邮件任务失败',
      data: { userId, username, email },
      timestamp: new Date().toISOString(),
    };
  }

  @Post('test/user-analytics')
  @ApiOperation({
    summary: '测试用户分析任务',
    description: '发送测试用户分析任务',
  })
  @ApiQuery({ name: 'userId', required: false, description: '用户ID' })
  async testUserAnalytics(@Query('userId') userId = `test_${Date.now()}`) {
    const analyticsData = {
      loginCount: Math.floor(Math.random() * 100),
      messageCount: Math.floor(Math.random() * 500),
      lastLogin: new Date().toISOString(),
      activeDays: Math.floor(Math.random() * 30),
    };

    const result = await this.taskService.sendUserAnalyticsTask(
      userId,
      analyticsData,
    );

    return {
      success: result,
      message: result ? '用户分析任务已发送' : '发送用户分析任务失败',
      data: { userId, analyticsData },
      timestamp: new Date().toISOString(),
    };
  }

  @Get('stats')
  @ApiOperation({
    summary: '获取消息队列统计',
    description: '获取消息队列的使用统计信息',
  })
  @ApiResponse({ status: 200, description: '返回统计信息' })
  async getStats() {
    const isReady = this.rabbitMQService.isReady();
    const eventConsumers = this.eventService.getConsumerTags();
    const taskConsumers = this.taskService.getConsumerTags();

    // 尝试获取队列消息数量
    let totalMessages = 0;
    const queues = ['email-tasks', 'analytics-tasks', 'export-tasks'];

    if (isReady) {
      const channel = this.rabbitMQService.getChannel();
      if (channel) {
        for (const queue of queues) {
          try {
            const info = await channel.checkQueue(queue);
            totalMessages += info.messageCount;
          } catch (error) {
            // 队列可能不存在，跳过
          }
        }
      }
    }

    return {
      rabbitmq: {
        connected: isReady,
        ready: isReady ? 'yes' : 'no',
      },
      consumers: {
        eventConsumers: eventConsumers.length,
        taskConsumers: taskConsumers.length,
        total: eventConsumers.length + taskConsumers.length,
      },
      queues: {
        monitored: queues.length,
        totalMessages,
      },
      timestamp: new Date().toISOString(),
    };
  }
}
