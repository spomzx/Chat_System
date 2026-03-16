import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { SafetyService } from './safety.service';
import { EvaluateSafetyDto } from './dto/evaluate-safety.dto';

@Controller('api/v1/safety')
export class SafetyController {
  constructor(private readonly safetyService: SafetyService) {}

  /**
   * 调试接口：直接评估一条消息
   * POST /api/v1/safety/evaluate
   */
  @Post('evaluate')
  async evaluate(@Body() dto: EvaluateSafetyDto) {
    const result = await this.safetyService.evaluate(dto.message, undefined, {
      conversationId: dto.conversationId,
      messageId: dto.messageId,
    });
    return result;
  }

  /**
   * Dashboard 统计数据
   * GET /api/v1/safety/stats
   */
  @Get('stats')
  async getStats() {
    return this.safetyService.getStats();
  }

  /**
   * 最近 Safety 日志
   * GET /api/v1/safety/logs?limit=50
   */
  @Get('logs')
  async getLogs(@Query('limit') limit?: string) {
    const take = limit ? Math.min(parseInt(limit, 10), 200) : 50;
    return this.safetyService.getRecentLogs(take);
  }

  /**
   * Top 规则命中排行
   * GET /api/v1/safety/top-rules
   */
  @Get('top-rules')
  async getTopRules() {
    return this.safetyService.getTopRules();
  }

  /**
   * 重新加载配置（运营更新 DB 后调用）
   * POST /api/v1/safety/reload-config
   */
  @Post('reload-config')
  async reloadConfig() {
    await this.safetyService.reloadConfig();
    return { success: true, message: 'Safety config reloaded' };
  }
}
