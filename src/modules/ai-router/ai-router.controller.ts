import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiRouterService } from './ai-router.service';
import { RouteMessageDto } from './dto/route-message.dto';
import { AiRouterLog } from './entities/ai-router-log.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller({ path: 'ai-router', version: '1' })
export class AiRouterController {
  constructor(
    private readonly aiRouterService: AiRouterService,
    @InjectRepository(AiRouterLog)
    private readonly aiRouterLogRepository: Repository<AiRouterLog>,
  ) {}

  @Post('route')
  async routeMessage(@Body() body: RouteMessageDto) {
    return this.aiRouterService.routeMessage(body);
  }

  @Get('intent-stats')
  @UseGuards(JwtAuthGuard)
  async getIntentStats(@Query('limit') limit?: string) {
    const take = Math.min(Math.max(Number(limit || 10), 1), 50);
    const rows = await this.aiRouterLogRepository
      .createQueryBuilder('log')
      .select('log.detectedIntent', 'intent')
      .addSelect('COUNT(1)', 'count')
      .where('log.detectedIntent IS NOT NULL')
      .andWhere("TRIM(log.detectedIntent) <> ''")
      .groupBy('log.detectedIntent')
      .orderBy('count', 'DESC')
      .limit(take)
      .getRawMany<{ intent: string; count: string }>();

    return rows.map((item) => ({
      intent: item.intent,
      count: Number(item.count || 0),
    }));
  }

  @Get('top-questions')
  @UseGuards(JwtAuthGuard)
  async getTopQuestions(
    @Query('limit') limit?: string,
    @Query('recent') recent?: string,
  ) {
    const take = Math.min(Math.max(Number(limit || 10), 1), 50);
    const recentRows = Math.min(Math.max(Number(recent || 300), 50), 2000);
    const rows = await this.aiRouterLogRepository.find({
      select: {
        toolInputJson: true,
      },
      order: { id: 'DESC' },
      take: recentRows,
    });

    const counter = new Map<string, number>();
    for (const row of rows) {
      const raw = String(row.toolInputJson || '').trim();
      if (!raw) continue;
      try {
        const json = JSON.parse(raw) as { query?: string };
        const query = String(json.query || '').trim();
        if (!query) continue;
        counter.set(query, (counter.get(query) || 0) + 1);
      } catch {
        continue;
      }
    }

    return Array.from(counter.entries())
      .map(([question, count]) => ({ question, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, take);
  }
}
