import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AiFeedbackAnalyticsService } from './ai-feedback-analytics.service';
import { CreateAiFeedbackDto } from './dto/create-ai-feedback.dto';
import { AiFeedbackService } from './ai-feedback.service';

@Controller({ path: 'ai-feedback', version: '1' })
@UseGuards(JwtAuthGuard)
export class AiFeedbackController {
  constructor(
    private readonly aiFeedbackService: AiFeedbackService,
    private readonly aiFeedbackAnalyticsService: AiFeedbackAnalyticsService,
  ) {}

  @Post()
  async createFeedback(@Body() body: CreateAiFeedbackDto) {
    return this.aiFeedbackService.createFeedback(body);
  }

  @Get('stats')
  async getStats() {
    return this.aiFeedbackService.getStats();
  }

  @Get('analytics/summary')
  async getAnalyticsSummary() {
    return this.aiFeedbackAnalyticsService.getSummary();
  }

  @Get('analytics/bad-intents')
  async getBadIntents(@Query('limit') limit?: string) {
    return this.aiFeedbackAnalyticsService.getBadIntents(Number(limit || 10));
  }

  @Get('analytics/bad-questions')
  async getBadQuestions(@Query('limit') limit?: string) {
    return this.aiFeedbackAnalyticsService.getBadQuestions(Number(limit || 10));
  }

  @Get('analytics/knowledge-hints')
  async getKnowledgeHints(@Query('limit') limit?: string) {
    return this.aiFeedbackAnalyticsService.getKnowledgeHints(Number(limit || 10));
  }

  @Get('analytics/trend')
  async getAnalyticsTrend(
    @Query('granularity') granularity?: 'day' | 'hour',
    @Query('days') days?: string,
    @Query('hours') hours?: string,
  ) {
    return this.aiFeedbackAnalyticsService.getTrend({
      granularity,
      days: Number(days || 7),
      hours: Number(hours || 24),
    });
  }

  @Get('by-message/:messageId')
  async getByMessage(@Param('messageId') messageId: string) {
    return this.aiFeedbackService.getByMessageId(messageId);
  }

  @Get('trend')
  async getTrend(
    @Query('granularity') granularity?: 'day' | 'hour',
    @Query('days') days?: string,
    @Query('hours') hours?: string,
  ) {
    return this.aiFeedbackService.getTrend({
      granularity,
      days: Number(days || 7),
      hours: Number(hours || 24),
    });
  }

  @Get('top-problems')
  async getTopProblems(@Query('limit') limit?: string) {
    return this.aiFeedbackService.getTopProblems(Number(limit || 5));
  }
}