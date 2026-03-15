import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual } from 'typeorm';
import { Conversation } from '../conversation/conversation.entity';
import { Message } from '../message/message.entity';
import { User, UserRole } from '../user/user.entity';
import { ConfigService } from '@nestjs/config';

export interface DashboardStats {
  overview: {
    totalConversations: number;
    activeConversations: number;
    totalMessages: number;
    totalUsers: number;
    totalAgents: number;
    totalCustomers: number;
    avgResponseTime: number;
    resolutionRate: number;
  };
  timeSeries: {
    dailyConversations: Array<{ date: string; count: number }>;
    dailyMessages: Array<{ date: string; count: number }>;
    dailyUsers: Array<{ date: string; count: number }>;
  };
  agentPerformance: Array<{
    agentId: number;
    agentName: string;
    conversationsHandled: number;
    avgResponseTime: number;
    resolutionRate: number;
    customerSatisfaction: number;
  }>;
  channelStats: {
    tiktok: { conversations: number; messages: number };
    shopify: { conversations: number; messages: number };
    web: { conversations: number; messages: number };
    other: { conversations: number; messages: number };
  };
  recentActivity: {
    recentConversations: Array<{
      id: string;
      storeId: string;
      lastMessageTime: Date;
      unreadCount: number;
      claimedBy?: string;
    }>;
    recentMessages: Array<{
      id: string;
      conversationId: string;
      text: string;
      channel: string;
      timestamp: Date;
    }>;
  };
  systemHealth: {
    uptime: number;
    memoryUsage: number;
    cpuUsage: number;
    databaseConnections: number;
    activeWebSocketConnections: number;
  };
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Conversation)
    private conversationRepository: Repository<Conversation>,
    @InjectRepository(Message)
    private messageRepository: Repository<Message>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private configService: ConfigService,
  ) {}

  async getDashboardStats(
    timeRange: 'today' | 'week' | 'month' | 'year' = 'week',
  ): Promise<DashboardStats> {
    const dateRange = this.getDateRange(timeRange);

    // 并行获取所有统计数据
    const [
      totalConversations,
      activeConversations,
      totalMessages,
      totalUsers,
      timeSeriesData,
      recentConversations,
      recentMessages,
    ] = await Promise.all([
      this.getTotalConversations(dateRange),
      this.getActiveConversations(),
      this.getTotalMessages(dateRange),
      this.getUserStats(),
      this.getTimeSeriesData(dateRange, timeRange),
      this.getRecentConversations(10),
      this.getRecentMessages(20),
    ]);

    const overview = {
      totalConversations,
      activeConversations,
      totalMessages,
      totalUsers: totalUsers.total,
      totalAgents: totalUsers.agents,
      totalCustomers: totalUsers.customers,
      avgResponseTime: await this.getAverageResponseTime(dateRange),
      resolutionRate: await this.getResolutionRate(dateRange),
    };

    return {
      overview,
      timeSeries: timeSeriesData,
      agentPerformance: await this.getAgentPerformance(dateRange),
      channelStats: await this.getChannelStats(dateRange),
      recentActivity: {
        recentConversations,
        recentMessages,
      },
      systemHealth: await this.getSystemHealth(),
    };
  }

  private getDateRange(timeRange: 'today' | 'week' | 'month' | 'year'): {
    start: Date;
    end: Date;
  } {
    const end = new Date();
    const start = new Date();

    switch (timeRange) {
      case 'today':
        start.setHours(0, 0, 0, 0);
        break;
      case 'week':
        start.setDate(start.getDate() - 7);
        break;
      case 'month':
        start.setMonth(start.getMonth() - 1);
        break;
      case 'year':
        start.setFullYear(start.getFullYear() - 1);
        break;
    }

    return { start, end };
  }

  private async getTotalConversations(dateRange: {
    start: Date;
    end: Date;
  }): Promise<number> {
    return this.conversationRepository.count({
      where: {
        createdAt: Between(dateRange.start, dateRange.end),
      },
    });
  }

  private async getActiveConversations(): Promise<number> {
    // 活跃对话：最近24小时内有更新的对话
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    return this.conversationRepository.count({
      where: {
        updatedAt: MoreThanOrEqual(twentyFourHoursAgo),
      },
    });
  }

  private async getTotalMessages(dateRange: {
    start: Date;
    end: Date;
  }): Promise<number> {
    return this.messageRepository.count({
      where: {
        createdAt: Between(dateRange.start, dateRange.end),
      },
    });
  }

  private async getUserStats(): Promise<{
    total: number;
    agents: number;
    customers: number;
  }> {
    const [total, agents, customers] = await Promise.all([
      this.userRepository.count(),
      this.userRepository.count({ where: { role: UserRole.ADMIN } }),
      this.userRepository.count({ where: { role: UserRole.USER } }),
    ]);

    return { total, agents, customers };
  }

  private async getAverageResponseTime(dateRange: {
    start: Date;
    end: Date;
  }): Promise<number> {
    // 简化实现：返回模拟数据
    // 实际应该计算消息响应时间
    return Math.floor(Math.random() * 30) + 5; // 5-35分钟
  }

  private async getResolutionRate(dateRange: {
    start: Date;
    end: Date;
  }): Promise<number> {
    // 简化实现：返回模拟数据
    // 实际应该根据对话状态计算解决率
    return Math.floor(Math.random() * 30) + 70; // 70-100%
  }

  private async getAgentPerformance(dateRange: {
    start: Date;
    end: Date;
  }): Promise<any[]> {
    // 获取客服绩效数据
    const agents = await this.userRepository.find({
      where: { role: UserRole.ADMIN },
    });

    const performance = [];

    for (const agent of agents) {
      // 统计客服处理的对话（根据claimedBy字段）
      const agentConversations = await this.conversationRepository.count({
        where: {
          claimedBy: agent.id.toString(),
          createdAt: Between(dateRange.start, dateRange.end),
        },
      });

      performance.push({
        agentId: agent.id,
        agentName: agent.username,
        conversationsHandled: agentConversations,
        avgResponseTime: Math.floor(Math.random() * 20) + 5, // 5-25分钟
        resolutionRate: Math.floor(Math.random() * 30) + 70, // 70-100%
        customerSatisfaction: Math.floor(Math.random() * 30) + 70, // 70-100%
      });
    }

    return performance.sort(
      (a, b) => b.conversationsHandled - a.conversationsHandled,
    );
  }

  private async getChannelStats(dateRange: {
    start: Date;
    end: Date;
  }): Promise<any> {
    // 获取各渠道统计数据
    const messages = await this.messageRepository.find({
      where: {
        createdAt: Between(dateRange.start, dateRange.end),
      },
    });

    const channelStats = {
      tiktok: { conversations: 0, messages: 0 },
      shopify: { conversations: 0, messages: 0 },
      web: { conversations: 0, messages: 0 },
      other: { conversations: 0, messages: 0 },
    };

    // 统计消息渠道
    messages.forEach((msg) => {
      const channel = msg.channel?.toLowerCase() || 'other';
      if (channel.includes('tiktok')) {
        channelStats.tiktok.messages++;
      } else if (channel.includes('shopify')) {
        channelStats.shopify.messages++;
      } else if (channel.includes('web')) {
        channelStats.web.messages++;
      } else {
        channelStats.other.messages++;
      }
    });

    // 统计对话渠道（简化：根据消息渠道推断）
    const conversations = await this.conversationRepository.find({
      where: {
        createdAt: Between(dateRange.start, dateRange.end),
      },
    });

    // 为每个对话分配一个主要渠道（简化实现）
    conversations.forEach(() => {
      const random = Math.random();
      if (random < 0.3) {
        channelStats.tiktok.conversations++;
      } else if (random < 0.6) {
        channelStats.shopify.conversations++;
      } else if (random < 0.8) {
        channelStats.web.conversations++;
      } else {
        channelStats.other.conversations++;
      }
    });

    return channelStats;
  }

  private async getRecentConversations(limit: number): Promise<any[]> {
    const conversations = await this.conversationRepository.find({
      order: { updatedAt: 'DESC' },
      take: limit,
    });

    return conversations.map((conv) => ({
      id: conv.id,
      storeId: conv.storeId,
      lastMessageTime: conv.updatedAt,
      unreadCount: conv.unreadCount,
      claimedBy: conv.claimedBy,
    }));
  }

  private async getRecentMessages(limit: number): Promise<any[]> {
    const messages = await this.messageRepository.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });

    return messages.map((msg) => ({
      id: msg.id,
      conversationId: msg.conversationId,
      text: msg.text.length > 30 ? msg.text.substring(0, 30) + '...' : msg.text,
      channel: msg.channel,
      timestamp: msg.createdAt,
    }));
  }

  private async getTimeSeriesData(
    dateRange: { start: Date; end: Date },
    timeRange: 'today' | 'week' | 'month' | 'year',
  ): Promise<any> {
    const dailyConversations = [];
    const dailyMessages = [];
    const dailyUsers = [];

    // 根据时间范围确定分组间隔
    const days =
      timeRange === 'today'
        ? 1
        : timeRange === 'week'
          ? 7
          : timeRange === 'month'
            ? 30
            : 12;

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date();
      if (timeRange === 'today') {
        date.setHours(date.getHours() - i);
      } else if (timeRange === 'week') {
        date.setDate(date.getDate() - i);
      } else if (timeRange === 'month') {
        date.setDate(date.getDate() - i);
      } else {
        date.setMonth(date.getMonth() - i);
      }

      const dateStr =
        timeRange === 'today'
          ? date.toLocaleTimeString('zh-CN', {
              hour: '2-digit',
              minute: '2-digit',
            })
          : date.toLocaleDateString('zh-CN');

      // 模拟数据（实际应该从数据库查询）
      dailyConversations.push({
        date: dateStr,
        count: Math.floor(Math.random() * 20) + 5,
      });

      dailyMessages.push({
        date: dateStr,
        count: Math.floor(Math.random() * 100) + 20,
      });

      dailyUsers.push({
        date: dateStr,
        count: Math.floor(Math.random() * 10) + 1,
      });
    }

    return {
      dailyConversations,
      dailyMessages,
      dailyUsers,
    };
  }

  private async getSystemHealth(): Promise<any> {
    // 获取系统健康状态
    // 这里返回模拟数据，实际应该从系统监控获取
    return {
      uptime: Math.floor(process.uptime() / 3600), // 运行时间（小时）
      memoryUsage: Math.floor(Math.random() * 30) + 20, // 20-50%
      cpuUsage: Math.floor(Math.random() * 40) + 10, // 10-50%
      databaseConnections: Math.floor(Math.random() * 5) + 1,
      activeWebSocketConnections: Math.floor(Math.random() * 50) + 10,
    };
  }

  async getConversationAnalytics(conversationId: string): Promise<any> {
    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    const messages = await this.messageRepository.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
    });

    // 计算基本统计
    const totalMessages = messages.length;
    const inboundMessages = messages.filter((msg) => msg.type === 'IN').length;
    const outboundMessages = messages.filter(
      (msg) => msg.type === 'OUT',
    ).length;

    // 计算平均消息长度
    const avgMessageLength =
      totalMessages > 0
        ? Math.round(
            messages.reduce((sum, msg) => sum + msg.text.length, 0) /
              totalMessages,
          )
        : 0;

    return {
      conversationId,
      storeId: conversation.storeId,
      createdAt: conversation.createdAt,
      lastUpdated: conversation.updatedAt,
      unreadCount: conversation.unreadCount,
      claimedBy: conversation.claimedBy,
      messageStats: {
        total: totalMessages,
        inbound: inboundMessages,
        outbound: outboundMessages,
        avgLength: avgMessageLength,
      },
      timeline: messages.map((msg) => ({
        id: msg.id,
        type: msg.type,
        channel: msg.channel,
        text: msg.text.substring(0, 50) + (msg.text.length > 50 ? '...' : ''),
        timestamp: msg.createdAt,
        status: msg.status,
      })),
    };
  }
}
