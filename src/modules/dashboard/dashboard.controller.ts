import { Controller, Get, Query, Param, UseGuards } from '@nestjs/common';
import { DashboardService, DashboardStats } from './dashboard.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../user/user.entity';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiQuery,
  ApiBearerAuth,
} from '@nestjs/swagger';

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller({ path: 'dashboard', version: '1' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  private normalizeTimeRange(
    value?: string,
  ): 'today' | 'week' | 'month' | 'year' {
    const normalized = String(value || '')
      .trim()
      .toLowerCase();
    if (
      normalized === 'today' ||
      normalized === 'week' ||
      normalized === 'month' ||
      normalized === 'year'
    ) {
      return normalized;
    }
    return 'week';
  }

  @Get('stats')
  @ApiOperation({
    summary: '获取仪表板统计数据',
    description: '获取系统的关键指标和统计数据',
  })
  @ApiQuery({
    name: 'timeRange',
    required: false,
    enum: ['today', 'week', 'month', 'year'],
    description: '时间范围',
  })
  @ApiResponse({ status: 200, description: '返回仪表板统计数据' })
  @ApiResponse({ status: 401, description: '未授权' })
  @ApiResponse({ status: 403, description: '权限不足' })
  async getDashboardStats(
    @Query('timeRange') timeRange?: string,
  ): Promise<DashboardStats> {
    return this.dashboardService.getDashboardStats(
      this.normalizeTimeRange(timeRange),
    );
  }

  @Get('conversation/:id/analytics')
  @ApiOperation({
    summary: '获取对话分析数据',
    description: '获取特定对话的详细分析数据',
  })
  @ApiResponse({ status: 200, description: '返回对话分析数据' })
  @ApiResponse({ status: 401, description: '未授权' })
  @ApiResponse({ status: 403, description: '权限不足' })
  @ApiResponse({ status: 404, description: '对话不存在' })
  async getConversationAnalytics(@Param('id') conversationId: string) {
    return this.dashboardService.getConversationAnalytics(conversationId);
  }

  @Get('overview')
  @ApiOperation({
    summary: '获取概览数据',
    description: '获取系统关键指标的概览数据',
  })
  @ApiResponse({ status: 200, description: '返回概览数据' })
  @ApiResponse({ status: 401, description: '未授权' })
  @ApiResponse({ status: 403, description: '权限不足' })
  async getOverview() {
    const stats = await this.dashboardService.getDashboardStats('week');
    return {
      overview: stats.overview,
      systemHealth: stats.systemHealth,
    };
  }

  @Get('realtime')
  @ApiOperation({
    summary: '获取实时数据',
    description: '获取系统的实时监控数据',
  })
  @ApiResponse({ status: 200, description: '返回实时数据' })
  @ApiResponse({ status: 401, description: '未授权' })
  @ApiResponse({ status: 403, description: '权限不足' })
  async getRealtimeData() {
    const stats = await this.dashboardService.getDashboardStats('today');
    return {
      activeConversations: stats.overview.activeConversations,
      onlineAgents: stats.overview.totalAgents,
      recentActivity: stats.recentActivity,
      systemHealth: stats.systemHealth,
    };
  }

  @Get('performance')
  @ApiOperation({
    summary: '获取性能数据',
    description: '获取客服绩效和系统性能数据',
  })
  @ApiResponse({ status: 200, description: '返回性能数据' })
  @ApiResponse({ status: 401, description: '未授权' })
  @ApiResponse({ status: 403, description: '权限不足' })
  async getPerformanceData() {
    const stats = await this.dashboardService.getDashboardStats('week');
    return {
      agentPerformance: stats.agentPerformance,
      channelStats: stats.channelStats,
      timeSeries: stats.timeSeries,
    };
  }
}
