import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { DashboardService, DashboardStats } from './dashboard.service';
import { Conversation } from '../conversation/conversation.entity';
import { Message } from '../message/message.entity';
import { User, UserRole } from '../user/user.entity';

describe('DashboardService', () => {
  let service: DashboardService;
  let conversationRepository: Repository<Conversation>;
  let messageRepository: Repository<Message>;
  let userRepository: Repository<User>;
  let configService: ConfigService;

  const mockConversationRepository = {
    count: jest.fn(),
    find: jest.fn(),
  };

  const mockMessageRepository = {
    count: jest.fn(),
    find: jest.fn(),
  };

  const mockUserRepository = {
    count: jest.fn(),
    find: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        {
          provide: getRepositoryToken(Conversation),
          useValue: mockConversationRepository,
        },
        {
          provide: getRepositoryToken(Message),
          useValue: mockMessageRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<DashboardService>(DashboardService);
    conversationRepository = module.get<Repository<Conversation>>(
      getRepositoryToken(Conversation),
    );
    messageRepository = module.get<Repository<Message>>(
      getRepositoryToken(Message),
    );
    userRepository = module.get<Repository<User>>(getRepositoryToken(User));
    configService = module.get<ConfigService>(ConfigService);

    // 重置所有模拟
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getDashboardStats', () => {
    it('should return dashboard stats for week time range', async () => {
      // 模拟数据
      const mockDateRange = {
        start: new Date('2024-01-01'),
        end: new Date('2024-01-08'),
      };

      // 模拟私有方法
      const getDateRangeSpy = jest
        .spyOn(service as any, 'getDateRange')
        .mockReturnValue(mockDateRange);
      const getTotalConversationsSpy = jest
        .spyOn(service as any, 'getTotalConversations')
        .mockResolvedValue(100);
      const getActiveConversationsSpy = jest
        .spyOn(service as any, 'getActiveConversations')
        .mockResolvedValue(25);
      const getTotalMessagesSpy = jest
        .spyOn(service as any, 'getTotalMessages')
        .mockResolvedValue(500);
      const getUserStatsSpy = jest
        .spyOn(service as any, 'getUserStats')
        .mockResolvedValue({ total: 50, agents: 5, customers: 45 });
      const getAverageResponseTimeSpy = jest
        .spyOn(service as any, 'getAverageResponseTime')
        .mockResolvedValue(15);
      const getResolutionRateSpy = jest
        .spyOn(service as any, 'getResolutionRate')
        .mockResolvedValue(85);
      const getTimeSeriesDataSpy = jest
        .spyOn(service as any, 'getTimeSeriesData')
        .mockResolvedValue({
          dailyConversations: [{ date: '2024-01-01', count: 10 }],
          dailyMessages: [{ date: '2024-01-01', count: 50 }],
          dailyUsers: [{ date: '2024-01-01', count: 5 }],
        });
      const getAgentPerformanceSpy = jest
        .spyOn(service as any, 'getAgentPerformance')
        .mockResolvedValue([
          {
            agentId: 1,
            agentName: 'Agent 1',
            conversationsHandled: 20,
            avgResponseTime: 10,
            resolutionRate: 90,
            customerSatisfaction: 95,
          },
        ]);
      const getChannelStatsSpy = jest
        .spyOn(service as any, 'getChannelStats')
        .mockResolvedValue({
          tiktok: { conversations: 40, messages: 200 },
          shopify: { conversations: 35, messages: 180 },
          web: { conversations: 20, messages: 100 },
          other: { conversations: 5, messages: 20 },
        });
      const getRecentConversationsSpy = jest
        .spyOn(service as any, 'getRecentConversations')
        .mockResolvedValue([
          {
            id: 'conv1',
            storeId: 'store1',
            lastMessageTime: new Date(),
            unreadCount: 2,
            claimedBy: 'Agent 1',
          },
        ]);
      const getRecentMessagesSpy = jest
        .spyOn(service as any, 'getRecentMessages')
        .mockResolvedValue([
          {
            id: 'msg1',
            conversationId: 'conv1',
            text: 'Hello',
            channel: 'tiktok',
            timestamp: new Date(),
          },
        ]);
      const getSystemHealthSpy = jest
        .spyOn(service as any, 'getSystemHealth')
        .mockResolvedValue({
          uptime: 86400,
          memoryUsage: 45.5,
          cpuUsage: 12.3,
          databaseConnections: 5,
          activeWebSocketConnections: 3,
        });

      const result = await service.getDashboardStats('week');

      expect(result).toBeDefined();
      expect(result.overview.totalConversations).toBe(100);
      expect(result.overview.activeConversations).toBe(25);
      expect(result.overview.totalMessages).toBe(500);
      expect(result.overview.totalUsers).toBe(50);
      expect(result.overview.totalAgents).toBe(5);
      expect(result.overview.totalCustomers).toBe(45);
      expect(result.overview.avgResponseTime).toBe(15);
      expect(result.overview.resolutionRate).toBe(85);
      expect(result.timeSeries).toBeDefined();
      expect(result.agentPerformance).toHaveLength(1);
      expect(result.channelStats).toBeDefined();
      expect(result.recentActivity.recentConversations).toHaveLength(1);
      expect(result.recentActivity.recentMessages).toHaveLength(1);
      expect(result.systemHealth).toBeDefined();

      // 清理spy
      getDateRangeSpy.mockRestore();
      getTotalConversationsSpy.mockRestore();
      getActiveConversationsSpy.mockRestore();
      getTotalMessagesSpy.mockRestore();
      getUserStatsSpy.mockRestore();
      getAverageResponseTimeSpy.mockRestore();
      getResolutionRateSpy.mockRestore();
      getTimeSeriesDataSpy.mockRestore();
      getAgentPerformanceSpy.mockRestore();
      getChannelStatsSpy.mockRestore();
      getRecentConversationsSpy.mockRestore();
      getRecentMessagesSpy.mockRestore();
      getSystemHealthSpy.mockRestore();
    });

    it('should use default time range when not specified', async () => {
      const getDateRangeSpy = jest
        .spyOn(service as any, 'getDateRange')
        .mockReturnValue({
          start: new Date(),
          end: new Date(),
        });

      // 模拟其他方法返回默认值
      jest.spyOn(service as any, 'getTotalConversations').mockResolvedValue(0);
      jest.spyOn(service as any, 'getActiveConversations').mockResolvedValue(0);
      jest.spyOn(service as any, 'getTotalMessages').mockResolvedValue(0);
      jest
        .spyOn(service as any, 'getUserStats')
        .mockResolvedValue({ total: 0, agents: 0, customers: 0 });
      jest.spyOn(service as any, 'getAverageResponseTime').mockResolvedValue(0);
      jest.spyOn(service as any, 'getResolutionRate').mockResolvedValue(0);
      jest.spyOn(service as any, 'getTimeSeriesData').mockResolvedValue({
        dailyConversations: [],
        dailyMessages: [],
        dailyUsers: [],
      });
      jest.spyOn(service as any, 'getAgentPerformance').mockResolvedValue([]);
      jest.spyOn(service as any, 'getChannelStats').mockResolvedValue({
        tiktok: { conversations: 0, messages: 0 },
        shopify: { conversations: 0, messages: 0 },
        web: { conversations: 0, messages: 0 },
        other: { conversations: 0, messages: 0 },
      });
      jest
        .spyOn(service as any, 'getRecentConversations')
        .mockResolvedValue([]);
      jest.spyOn(service as any, 'getRecentMessages').mockResolvedValue([]);
      jest.spyOn(service as any, 'getSystemHealth').mockResolvedValue({
        uptime: 0,
        memoryUsage: 0,
        cpuUsage: 0,
        databaseConnections: 0,
        activeWebSocketConnections: 0,
      });

      const result = await service.getDashboardStats();

      expect(getDateRangeSpy).toHaveBeenCalledWith('week');
      expect(result).toBeDefined();

      getDateRangeSpy.mockRestore();
    });
  });

  describe('getDateRange', () => {
    it('should return correct date range for today', () => {
      const now = new Date('2024-01-15T12:00:00Z');
      jest.useFakeTimers().setSystemTime(now);

      const result = (service as any).getDateRange('today');

      expect(result.start.getHours()).toBe(0);
      expect(result.start.getMinutes()).toBe(0);
      expect(result.start.getSeconds()).toBe(0);
      expect(result.start.getMilliseconds()).toBe(0);
      expect(result.end).toEqual(now);

      jest.useRealTimers();
    });

    it('should return correct date range for week', () => {
      const now = new Date('2024-01-15T12:00:00Z');
      jest.useFakeTimers().setSystemTime(now);

      const result = (service as any).getDateRange('week');
      const expectedStart = new Date(now);
      expectedStart.setDate(expectedStart.getDate() - 7);

      expect(result.start).toEqual(expectedStart);
      expect(result.end).toEqual(now);

      jest.useRealTimers();
    });

    it('should return correct date range for month', () => {
      const now = new Date('2024-01-15T12:00:00Z');
      jest.useFakeTimers().setSystemTime(now);

      const result = (service as any).getDateRange('month');
      const expectedStart = new Date(now);
      expectedStart.setMonth(expectedStart.getMonth() - 1);

      expect(result.start).toEqual(expectedStart);
      expect(result.end).toEqual(now);

      jest.useRealTimers();
    });

    it('should return correct date range for year', () => {
      const now = new Date('2024-01-15T12:00:00Z');
      jest.useFakeTimers().setSystemTime(now);

      const result = (service as any).getDateRange('year');
      const expectedStart = new Date(now);
      expectedStart.setFullYear(expectedStart.getFullYear() - 1);

      expect(result.start).toEqual(expectedStart);
      expect(result.end).toEqual(now);

      jest.useRealTimers();
    });
  });

  describe('getTotalConversations', () => {
    it('should return conversation count for date range', async () => {
      const dateRange = {
        start: new Date('2024-01-01'),
        end: new Date('2024-01-08'),
      };
      mockConversationRepository.count.mockResolvedValue(100);

      const result = await (service as any).getTotalConversations(dateRange);

      expect(mockConversationRepository.count).toHaveBeenCalledWith({
        where: {
          createdAt: expect.anything(), // Between(dateRange.start, dateRange.end)
        },
      });
      expect(result).toBe(100);
    });
  });

  describe('getActiveConversations', () => {
    it('should return active conversation count', async () => {
      mockConversationRepository.count.mockResolvedValue(25);

      const result = await (service as any).getActiveConversations();

      expect(mockConversationRepository.count).toHaveBeenCalledWith({
        where: {
          updatedAt: expect.anything(), // MoreThanOrEqual(twentyFourHoursAgo)
        },
      });
      expect(result).toBe(25);
    });
  });

  describe('getTotalMessages', () => {
    it('should return message count for date range', async () => {
      const dateRange = {
        start: new Date('2024-01-01'),
        end: new Date('2024-01-08'),
      };
      mockMessageRepository.count.mockResolvedValue(500);

      const result = await (service as any).getTotalMessages(dateRange);

      expect(mockMessageRepository.count).toHaveBeenCalledWith({
        where: {
          createdAt: expect.anything(), // Between(dateRange.start, dateRange.end)
        },
      });
      expect(result).toBe(500);
    });
  });

  describe('getUserStats', () => {
    it('should return user statistics', async () => {
      mockUserRepository.count
        .mockResolvedValueOnce(50) // total
        .mockResolvedValueOnce(5) // agents
        .mockResolvedValueOnce(45); // customers

      const result = await (service as any).getUserStats();

      expect(mockUserRepository.count).toHaveBeenCalledTimes(3);
      expect(result).toEqual({
        total: 50,
        agents: 5,
        customers: 45,
      });
    });
  });

  describe('getAverageResponseTime', () => {
    it('should return a number between 5 and 35', async () => {
      const dateRange = { start: new Date(), end: new Date() };

      // 由于使用了Math.random，我们需要模拟它
      const originalMathRandom = Math.random;
      Math.random = jest.fn(() => 0.5); // 返回0.5，这样结果应该是 5 + (0.5 * 30) = 20

      const result = await (service as any).getAverageResponseTime(dateRange);

      expect(result).toBeGreaterThanOrEqual(5);
      expect(result).toBeLessThanOrEqual(35);

      Math.random = originalMathRandom;
    });
  });

  describe('getResolutionRate', () => {
    it('should return a number between 70 and 100', async () => {
      const dateRange = { start: new Date(), end: new Date() };

      // 模拟Math.random
      const originalMathRandom = Math.random;
      Math.random = jest.fn(() => 0.5); // 返回0.5，这样结果应该是 70 + (0.5 * 30) = 85

      const result = await (service as any).getResolutionRate(dateRange);

      expect(result).toBeGreaterThanOrEqual(70);
      expect(result).toBeLessThanOrEqual(100);

      Math.random = originalMathRandom;
    });
  });
});
