import { Test, TestingModule } from '@nestjs/testing';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { ExecutionContext } from '@nestjs/common';

describe('DashboardController', () => {
  let controller: DashboardController;
  let dashboardService: DashboardService;

  const mockDashboardService = {
    getDashboardStats: jest.fn(),
    getConversationAnalytics: jest.fn(),
  };

  const mockJwtAuthGuard = {
    canActivate: jest.fn((context: ExecutionContext) => true),
  };

  const mockRolesGuard = {
    canActivate: jest.fn((context: ExecutionContext) => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [
        {
          provide: DashboardService,
          useValue: mockDashboardService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(mockJwtAuthGuard)
      .overrideGuard(RolesGuard)
      .useValue(mockRolesGuard)
      .compile();

    controller = module.get<DashboardController>(DashboardController);
    dashboardService = module.get<DashboardService>(DashboardService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getDashboardStats', () => {
    it('should return dashboard stats with default time range', async () => {
      const mockStats = {
        overview: {
          totalConversations: 100,
          activeConversations: 25,
          totalMessages: 500,
          totalUsers: 50,
          totalAgents: 5,
          totalCustomers: 45,
          avgResponseTime: 15,
          resolutionRate: 85,
        },
        timeSeries: {
          dailyConversations: [{ date: '2024-01-01', count: 10 }],
          dailyMessages: [{ date: '2024-01-01', count: 50 }],
          dailyUsers: [{ date: '2024-01-01', count: 5 }],
        },
        agentPerformance: [
          {
            agentId: 1,
            agentName: 'Agent 1',
            conversationsHandled: 20,
            avgResponseTime: 10,
            resolutionRate: 90,
            customerSatisfaction: 95,
          },
        ],
        channelStats: {
          tiktok: { conversations: 40, messages: 200 },
          shopify: { conversations: 35, messages: 180 },
          web: { conversations: 20, messages: 100 },
          other: { conversations: 5, messages: 20 },
        },
        recentActivity: {
          recentConversations: [
            {
              id: 'conv1',
              storeId: 'store1',
              lastMessageTime: new Date(),
              unreadCount: 2,
              claimedBy: 'Agent 1',
            },
          ],
          recentMessages: [
            {
              id: 'msg1',
              conversationId: 'conv1',
              text: 'Hello',
              channel: 'tiktok',
              timestamp: new Date(),
            },
          ],
        },
        systemHealth: {
          uptime: 86400,
          memoryUsage: 45.5,
          cpuUsage: 12.3,
          databaseConnections: 5,
          activeWebSocketConnections: 3,
        },
      };

      mockDashboardService.getDashboardStats.mockResolvedValue(mockStats);

      const result = await controller.getDashboardStats();

      expect(dashboardService.getDashboardStats).toHaveBeenCalledWith('week');
      expect(result).toEqual(mockStats);
    });

    it('should return dashboard stats with specified time range', async () => {
      const mockStats = {
        overview: {
          totalConversations: 50,
          activeConversations: 10,
          totalMessages: 200,
          totalUsers: 30,
          totalAgents: 3,
          totalCustomers: 27,
          avgResponseTime: 20,
          resolutionRate: 75,
        },
        timeSeries: {
          dailyConversations: [{ date: '2024-01-01', count: 5 }],
          dailyMessages: [{ date: '2024-01-01', count: 25 }],
          dailyUsers: [{ date: '2024-01-01', count: 3 }],
        },
        agentPerformance: [],
        channelStats: {
          tiktok: { conversations: 20, messages: 100 },
          shopify: { conversations: 15, messages: 80 },
          web: { conversations: 10, messages: 50 },
          other: { conversations: 5, messages: 20 },
        },
        recentActivity: {
          recentConversations: [],
          recentMessages: [],
        },
        systemHealth: {
          uptime: 43200,
          memoryUsage: 35.5,
          cpuUsage: 8.3,
          databaseConnections: 3,
          activeWebSocketConnections: 1,
        },
      };

      mockDashboardService.getDashboardStats.mockResolvedValue(mockStats);

      const result = await controller.getDashboardStats('month');

      expect(dashboardService.getDashboardStats).toHaveBeenCalledWith('month');
      expect(result).toEqual(mockStats);
    });
  });

  describe('getConversationAnalytics', () => {
    it('should return conversation analytics for given conversation id', async () => {
      const conversationId = 'conv123';
      const mockAnalytics = {
        conversationId: 'conv123',
        totalMessages: 15,
        avgResponseTime: 120,
        sentimentScore: 0.8,
        topics: ['shipping', 'payment'],
        agentPerformance: {
          responseCount: 8,
          avgResponseTime: 45,
          customerSatisfaction: 4.5,
        },
      };

      mockDashboardService.getConversationAnalytics.mockResolvedValue(
        mockAnalytics,
      );

      const result = await controller.getConversationAnalytics(conversationId);

      expect(dashboardService.getConversationAnalytics).toHaveBeenCalledWith(
        conversationId,
      );
      expect(result).toEqual(mockAnalytics);
    });
  });

  describe('getOverview', () => {
    it('should return overview data', async () => {
      const mockStats = {
        overview: {
          totalConversations: 100,
          activeConversations: 25,
          totalMessages: 500,
          totalUsers: 50,
          totalAgents: 5,
          totalCustomers: 45,
          avgResponseTime: 15,
          resolutionRate: 85,
        },
        systemHealth: {
          uptime: 86400,
          memoryUsage: 45.5,
          cpuUsage: 12.3,
          databaseConnections: 5,
          activeWebSocketConnections: 3,
        },
        // 其他字段不需要
        timeSeries: {} as any,
        agentPerformance: [],
        channelStats: {} as any,
        recentActivity: {} as any,
      };

      mockDashboardService.getDashboardStats.mockResolvedValue(mockStats);

      const result = await controller.getOverview();

      expect(dashboardService.getDashboardStats).toHaveBeenCalledWith('week');
      expect(result).toEqual({
        overview: mockStats.overview,
        systemHealth: mockStats.systemHealth,
      });
    });
  });

  describe('getRealtimeData', () => {
    it('should return realtime data', async () => {
      const mockStats = {
        overview: {
          totalConversations: 100,
          activeConversations: 25,
          totalMessages: 500,
          totalUsers: 50,
          totalAgents: 5,
          totalCustomers: 45,
          avgResponseTime: 15,
          resolutionRate: 85,
        },
        recentActivity: {
          recentConversations: [
            {
              id: 'conv1',
              storeId: 'store1',
              lastMessageTime: new Date(),
              unreadCount: 2,
              claimedBy: 'Agent 1',
            },
          ],
          recentMessages: [
            {
              id: 'msg1',
              conversationId: 'conv1',
              text: 'Hello',
              channel: 'tiktok',
              timestamp: new Date(),
            },
          ],
        },
        systemHealth: {
          uptime: 86400,
          memoryUsage: 45.5,
          cpuUsage: 12.3,
          databaseConnections: 5,
          activeWebSocketConnections: 3,
        },
        // 其他字段不需要
        timeSeries: {} as any,
        agentPerformance: [],
        channelStats: {} as any,
      };

      mockDashboardService.getDashboardStats.mockResolvedValue(mockStats);

      const result = await controller.getRealtimeData();

      expect(dashboardService.getDashboardStats).toHaveBeenCalledWith('today');
      expect(result).toEqual({
        activeConversations: 25,
        onlineAgents: 5,
        recentActivity: mockStats.recentActivity,
        systemHealth: mockStats.systemHealth,
      });
    });
  });

  describe('getPerformanceData', () => {
    it('should return performance data', async () => {
      const mockStats = {
        agentPerformance: [
          {
            agentId: 1,
            agentName: 'Agent 1',
            conversationsHandled: 20,
            avgResponseTime: 10,
            resolutionRate: 90,
            customerSatisfaction: 95,
          },
        ],
        channelStats: {
          tiktok: { conversations: 40, messages: 200 },
          shopify: { conversations: 35, messages: 180 },
          web: { conversations: 20, messages: 100 },
          other: { conversations: 5, messages: 20 },
        },
        timeSeries: {
          dailyConversations: [{ date: '2024-01-01', count: 10 }],
          dailyMessages: [{ date: '2024-01-01', count: 50 }],
          dailyUsers: [{ date: '2024-01-01', count: 5 }],
        },
        // 其他字段不需要
        overview: {} as any,
        recentActivity: {} as any,
        systemHealth: {} as any,
      };

      mockDashboardService.getDashboardStats.mockResolvedValue(mockStats);

      const result = await controller.getPerformanceData();

      expect(dashboardService.getDashboardStats).toHaveBeenCalledWith('week');
      expect(result).toEqual({
        agentPerformance: mockStats.agentPerformance,
        channelStats: mockStats.channelStats,
        timeSeries: mockStats.timeSeries,
      });
    });
  });
});
