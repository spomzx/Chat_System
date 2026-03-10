import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RabbitMQService } from '../rabbitmq.service';

export interface EmailTask {
  taskId: string;
  type: 'welcome_email' | 'notification_email' | 'password_reset';
  to: string;
  subject: string;
  body: string;
  data?: Record<string, any>;
}

export interface AnalyticsTask {
  taskId: string;
  type: 'user_analytics' | 'conversation_analytics' | 'message_analytics';
  data: any;
  timestamp: string;
}

export interface ExportTask {
  taskId: string;
  type: 'data_export' | 'report_export';
  format: 'csv' | 'excel' | 'pdf';
  data: any;
  userId: string;
}

@Injectable()
export class TaskService implements OnModuleInit {
  private readonly logger = new Logger(TaskService.name);
  private consumerTags: string[] = [];

  constructor(private readonly rabbitMQService: RabbitMQService) {}

  async onModuleInit() {
    // 等待RabbitMQ连接
    setTimeout(async () => {
      await this.setupTaskConsumers();
    }, 3000);
  }

  private async setupTaskConsumers(): Promise<void> {
    try {
      // 处理邮件任务
      const emailTaskTag = await this.rabbitMQService.processTasks(
        'email-tasks',
        this.handleEmailTask.bind(this),
        5, // 并发处理5个任务
      );
      this.consumerTags.push(emailTaskTag);
      this.logger.log('Started processing email tasks');

      // 处理分析任务
      const analyticsTaskTag = await this.rabbitMQService.processTasks(
        'analytics-tasks',
        this.handleAnalyticsTask.bind(this),
        3, // 并发处理3个任务
      );
      this.consumerTags.push(analyticsTaskTag);
      this.logger.log('Started processing analytics tasks');

      // 处理导出任务
      const exportTaskTag = await this.rabbitMQService.processTasks(
        'export-tasks',
        this.handleExportTask.bind(this),
        2, // 并发处理2个任务
      );
      this.consumerTags.push(exportTaskTag);
      this.logger.log('Started processing export tasks');
    } catch (error) {
      this.logger.error('Failed to setup task consumers:', error);
    }
  }

  // 发送邮件任务
  async sendEmailTask(task: EmailTask): Promise<boolean> {
    try {
      const result = await this.rabbitMQService.sendTask(
        'email',
        task,
        'email-tasks',
      );
      this.logger.log(`Sent email task ${task.taskId} to queue`);
      return result;
    } catch (error) {
      this.logger.error('Failed to send email task:', error);
      return false;
    }
  }

  // 发送分析任务
  async sendAnalyticsTask(task: AnalyticsTask): Promise<boolean> {
    try {
      const result = await this.rabbitMQService.sendTask(
        'analytics',
        task,
        'analytics-tasks',
      );
      this.logger.log(`Sent analytics task ${task.taskId} to queue`);
      return result;
    } catch (error) {
      this.logger.error('Failed to send analytics task:', error);
      return false;
    }
  }

  // 发送导出任务
  async sendExportTask(task: ExportTask): Promise<boolean> {
    try {
      const result = await this.rabbitMQService.sendTask(
        'export',
        task,
        'export-tasks',
      );
      this.logger.log(`Sent export task ${task.taskId} to queue`);
      return result;
    } catch (error) {
      this.logger.error('Failed to send export task:', error);
      return false;
    }
  }

  // 处理邮件任务
  private async handleEmailTask(
    data: EmailTask,
    taskType: string,
  ): Promise<void> {
    this.logger.log(`Processing ${taskType} task ${data.taskId}`);

    try {
      switch (data.type) {
        case 'welcome_email':
          await this.sendWelcomeEmail(data);
          break;
        case 'notification_email':
          await this.sendNotificationEmail(data);
          break;
        case 'password_reset':
          await this.sendPasswordResetEmail(data);
          break;
        default:
          this.logger.warn(`Unknown email type: ${data.type}`);
      }

      this.logger.log(`Successfully processed email task ${data.taskId}`);
    } catch (error) {
      this.logger.error(`Failed to process email task ${data.taskId}:`, error);
      throw error; // 重新抛出错误，让消息重新入队
    }
  }

  // 处理分析任务
  private async handleAnalyticsTask(
    data: AnalyticsTask,
    taskType: string,
  ): Promise<void> {
    this.logger.log(`Processing ${taskType} task ${data.taskId}`);

    try {
      switch (data.type) {
        case 'user_analytics':
          await this.processUserAnalytics(data);
          break;
        case 'conversation_analytics':
          await this.processConversationAnalytics(data);
          break;
        case 'message_analytics':
          await this.processMessageAnalytics(data);
          break;
        default:
          this.logger.warn(`Unknown analytics type: ${data.type}`);
      }

      this.logger.log(`Successfully processed analytics task ${data.taskId}`);
    } catch (error) {
      this.logger.error(
        `Failed to process analytics task ${data.taskId}:`,
        error,
      );
      throw error;
    }
  }

  // 处理导出任务
  private async handleExportTask(
    data: ExportTask,
    taskType: string,
  ): Promise<void> {
    this.logger.log(`Processing ${taskType} task ${data.taskId}`);

    try {
      switch (data.type) {
        case 'data_export':
          await this.exportData(data);
          break;
        case 'report_export':
          await this.exportReport(data);
          break;
        default:
          this.logger.warn(`Unknown export type: ${data.type}`);
      }

      this.logger.log(`Successfully processed export task ${data.taskId}`);
    } catch (error) {
      this.logger.error(`Failed to process export task ${data.taskId}:`, error);
      throw error;
    }
  }

  // 邮件处理具体实现
  private async sendWelcomeEmail(task: EmailTask): Promise<void> {
    this.logger.log(`Sending welcome email to ${task.to}`);
    // 模拟发送邮件
    await new Promise((resolve) => setTimeout(resolve, 200));
    this.logger.log(`Welcome email sent to ${task.to}`);
  }

  private async sendNotificationEmail(task: EmailTask): Promise<void> {
    this.logger.log(`Sending notification email to ${task.to}`);
    // 模拟发送邮件
    await new Promise((resolve) => setTimeout(resolve, 150));
    this.logger.log(`Notification email sent to ${task.to}`);
  }

  private async sendPasswordResetEmail(task: EmailTask): Promise<void> {
    this.logger.log(`Sending password reset email to ${task.to}`);
    // 模拟发送邮件
    await new Promise((resolve) => setTimeout(resolve, 100));
    this.logger.log(`Password reset email sent to ${task.to}`);
  }

  // 分析处理具体实现
  private async processUserAnalytics(task: AnalyticsTask): Promise<void> {
    this.logger.log(`Processing user analytics for task ${task.taskId}`);
    // 模拟分析处理
    await new Promise((resolve) => setTimeout(resolve, 300));
    this.logger.log(`User analytics processed for task ${task.taskId}`);
  }

  private async processConversationAnalytics(
    task: AnalyticsTask,
  ): Promise<void> {
    this.logger.log(
      `Processing conversation analytics for task ${task.taskId}`,
    );
    // 模拟分析处理
    await new Promise((resolve) => setTimeout(resolve, 400));
    this.logger.log(`Conversation analytics processed for task ${task.taskId}`);
  }

  private async processMessageAnalytics(task: AnalyticsTask): Promise<void> {
    this.logger.log(`Processing message analytics for task ${task.taskId}`);
    // 模拟分析处理
    await new Promise((resolve) => setTimeout(resolve, 250));
    this.logger.log(`Message analytics processed for task ${task.taskId}`);
  }

  // 导出处理具体实现
  private async exportData(task: ExportTask): Promise<void> {
    this.logger.log(
      `Exporting data in ${task.format} format for user ${task.userId}`,
    );
    // 模拟导出处理
    await new Promise((resolve) => setTimeout(resolve, 500));
    this.logger.log(`Data exported for user ${task.userId}`);
  }

  private async exportReport(task: ExportTask): Promise<void> {
    this.logger.log(
      `Exporting report in ${task.format} format for user ${task.userId}`,
    );
    // 模拟导出处理
    await new Promise((resolve) => setTimeout(resolve, 600));
    this.logger.log(`Report exported for user ${task.userId}`);
  }

  // 便捷方法：发送欢迎邮件任务
  async sendWelcomeEmailTask(
    userId: string,
    username: string,
    email: string,
  ): Promise<boolean> {
    const task: EmailTask = {
      taskId: `welcome_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: 'welcome_email',
      to: email,
      subject: '欢迎使用客服系统',
      body: `亲爱的 ${username}，欢迎使用我们的客服系统！`,
      data: { userId, username },
    };

    return this.sendEmailTask(task);
  }

  // 便捷方法：发送用户分析任务
  async sendUserAnalyticsTask(
    userId: string,
    analyticsData: any,
  ): Promise<boolean> {
    const task: AnalyticsTask = {
      taskId: `user_analytics_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: 'user_analytics',
      data: { userId, ...analyticsData },
      timestamp: new Date().toISOString(),
    };

    return this.sendAnalyticsTask(task);
  }

  // 获取所有活跃的消费者标签
  getConsumerTags(): string[] {
    return this.consumerTags;
  }

  // 取消所有任务处理
  async stopAllTasks(): Promise<void> {
    for (const consumerTag of this.consumerTags) {
      try {
        const channel = this.rabbitMQService.getChannel();
        if (channel) {
          await channel.cancel(consumerTag);
          this.logger.log(`Cancelled task consumer ${consumerTag}`);
        }
      } catch (error) {
        this.logger.error(
          `Failed to cancel task consumer ${consumerTag}:`,
          error,
        );
      }
    }
    this.consumerTags = [];
  }
}
