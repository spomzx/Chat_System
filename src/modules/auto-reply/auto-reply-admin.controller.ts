import {
  Body,
  Controller,
  Get,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AutoReplyLog } from './auto-reply-log.entity';
import { Message } from '../message/message.entity';
import {
  AutoReplyConfigService,
  AutoReplyRuntimeConfig,
} from './auto-reply-config.service';

@Controller({ path: 'auto-reply', version: '1' })
@UseGuards(JwtAuthGuard)
export class AutoReplyAdminController {
  constructor(
    private readonly autoReplyConfigService: AutoReplyConfigService,
    @InjectRepository(AutoReplyLog)
    private readonly autoReplyLogRepository: Repository<AutoReplyLog>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
  ) {}

  @Get('config')
  async getConfig() {
    const config = await this.autoReplyConfigService.getConfig();
    const rows = await this.autoReplyConfigService.getConfigRows();
    return {
      config,
      rows,
    };
  }

  @Put('config')
  async updateConfig(@Body() body: Partial<AutoReplyRuntimeConfig>) {
    const config = await this.autoReplyConfigService.updateConfig(body || {});
    return {
      ok: true,
      config,
    };
  }

  @Get('logs')
  async getLogs(
    @Query('limit') limit?: string,
    @Query('page') page?: string,
  ) {
    const take = Math.min(Math.max(Number(limit || 20), 1), 200);
    const currentPage = Math.max(Number(page || 1), 1);
    const skip = (currentPage - 1) * take;

    const [items, total] = await this.autoReplyLogRepository.findAndCount({
      order: { id: 'DESC' },
      take,
      skip,
    });

    return {
      total,
      page: currentPage,
      limit: take,
      items,
    };
  }

  @Get('stats')
  async getStats() {
    const totalMessages = await this.messageRepository.count();
    const totalLogs = await this.autoReplyLogRepository.count();
    const allowCount = await this.autoReplyLogRepository.count({
      where: { policyDecision: 'ALLOW' },
    });
    const blockCount = await this.autoReplyLogRepository.count({
      where: { policyDecision: 'BLOCK' },
    });
    const humanRequiredCount = await this.autoReplyLogRepository.count({
      where: { policyDecision: 'HUMAN_REQUIRED' },
    });
    const sentCount = await this.autoReplyLogRepository.count({
      where: { sent: true },
    });

    const recent24hThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent24hSentCount = await this.autoReplyLogRepository.count({
      where: {
        sent: true,
        createdAt: MoreThan(recent24hThreshold),
      },
    });

    return {
      totalMessages,
      totalLogs,
      allowCount,
      blockCount,
      humanRequiredCount,
      sentCount,
      recent24hSentCount,
    };
  }

  @Get('trend')
  async getTrend() {
    const hours: Array<{ hour: string; sent: number }> = [];
    const now = new Date();
    const points = 24;
    const hourKeys: string[] = [];

    for (let i = points - 1; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 60 * 60 * 1000);
      d.setMinutes(0, 0, 0);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}`;
      hourKeys.push(key);
      hours.push({
        hour: String(d.getHours()).padStart(2, '0'),
        sent: 0,
      });
    }

    const threshold = new Date(now.getTime() - (points - 1) * 60 * 60 * 1000);
    const rows = await this.autoReplyLogRepository.find({
      where: {
        sent: true,
        createdAt: MoreThan(threshold),
      },
      select: {
        createdAt: true,
      },
      order: { createdAt: 'ASC' },
    });

    const counter = new Map<string, number>();
    for (const row of rows) {
      const d = new Date(row.createdAt);
      d.setMinutes(0, 0, 0);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}`;
      counter.set(key, (counter.get(key) || 0) + 1);
    }

    for (let i = 0; i < hourKeys.length; i += 1) {
      hours[i].sent = counter.get(hourKeys[i]) || 0;
    }

    return hours;
  }

  @Get('error-stats')
  async getErrorStats(@Query('limit') limit?: string) {
    const take = Math.min(Math.max(Number(limit || 20), 1), 100);
    const rows = await this.autoReplyLogRepository
      .createQueryBuilder('log')
      .select('log.errorMessage', 'error')
      .addSelect('COUNT(1)', 'count')
      .where('log.errorMessage IS NOT NULL')
      .andWhere("TRIM(log.errorMessage) <> ''")
      .groupBy('log.errorMessage')
      .orderBy('count', 'DESC')
      .limit(take)
      .getRawMany<{ error: string; count: string }>();

    return rows.map((item) => ({
      error: item.error,
      count: Number(item.count || 0),
    }));
  }
}
