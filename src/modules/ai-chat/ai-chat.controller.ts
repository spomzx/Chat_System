import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { AIChatService } from './ai-chat.service';
import type { AIChatRequest, AIChatResponse } from './ai-chat.service';
import { AIChatSession } from './entities/ai-chat-session.entity';
import { AIProvider } from './entities/ai-provider.entity';
import { AIKnowledgeBase } from './entities/ai-knowledge-base.entity';
import { AIIntent } from './entities/ai-intent.entity';
import {
  GetSessionsQueryDto,
  SearchKnowledgeBaseQueryDto,
  TestIntentDetectionDto,
  CloseSessionDto,
  SessionStatsQueryDto,
} from './dto/ai-chat.dto';

@ApiTags('AI Chat')
@Controller({ path: 'ai-chat', version: '1' })
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AIChatController {
  constructor(private readonly aiChatService: AIChatService) {}

  @Post('chat')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'AI聊天', description: '与AI客服进行对话' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        conversationId: { type: 'string', description: '对话ID' },
        userId: { type: 'string', description: '用户ID' },
        channel: { type: 'string', description: '渠道' },
        message: { type: 'string', description: '用户消息' },
        context: {
          type: 'object',
          description: '上下文信息',
          properties: {
            sessionId: { type: 'string', description: '会话ID' },
            language: { type: 'string', description: '语言' },
            metadata: { type: 'object', description: '元数据' },
          },
        },
        options: {
          type: 'object',
          description: '选项',
          properties: {
            providerId: { type: 'string', description: 'AI提供商ID' },
            model: { type: 'string', description: '模型名称' },
            temperature: { type: 'number', description: '温度参数' },
            maxTokens: { type: 'number', description: '最大token数' },
            useKnowledgeBase: {
              type: 'boolean',
              description: '是否使用知识库',
            },
            useIntentDetection: {
              type: 'boolean',
              description: '是否使用意图检测',
            },
            useSkills: { type: 'boolean', description: '是否使用技能' },
          },
        },
      },
      required: ['conversationId', 'channel', 'message'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'AI回复',
    schema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: '会话ID' },
        message: { type: 'string', description: 'AI回复消息' },
        metadata: {
          type: 'object',
          description: '元数据',
          properties: {
            provider: { type: 'string', description: 'AI提供商' },
            model: { type: 'string', description: '模型名称' },
            tokensUsed: { type: 'number', description: '使用的token数' },
            responseTime: { type: 'number', description: '响应时间(ms)' },
            confidence: { type: 'number', description: '置信度' },
            intent: { type: 'string', description: '检测到的意图' },
            skillsUsed: {
              type: 'array',
              items: { type: 'string' },
              description: '使用的技能',
            },
            knowledgeBaseReferences: {
              type: 'array',
              items: { type: 'string' },
              description: '知识库引用',
            },
            sentiment: { type: 'string', description: '情感分析' },
          },
        },
      },
    },
  })
  @ApiResponse({ status: 400, description: '请求参数错误' })
  @ApiResponse({ status: 401, description: '未授权' })
  @ApiResponse({ status: 500, description: '服务器内部错误' })
  async chat(@Body() request: AIChatRequest): Promise<AIChatResponse> {
    return this.aiChatService.chat(request);
  }

  @Get('sessions')
  @Roles('admin', 'super_admin')
  @ApiOperation({
    summary: '获取AI会话列表',
    description: '获取所有AI聊天会话',
  })
  @ApiResponse({
    status: 200,
    description: '会话列表',
    type: [AIChatSession],
  })
  async getSessions(
    @Query() query: GetSessionsQueryDto,
  ): Promise<AIChatSession[]> {
    const { conversationId, userId, status, page = 1, limit = 20 } = query;
    const offset = (page - 1) * limit;
    
    return this.aiChatService.findSessions(
      { conversationId, userId, status },
      { limit, offset },
    );
  }

  @Get('sessions/:id')
  @Roles('admin', 'super_admin')
  @ApiOperation({
    summary: '获取会话详情',
    description: '获取指定AI聊天会话的详细信息',
  })
  @ApiResponse({
    status: 200,
    description: '会话详情',
    type: AIChatSession,
  })
  @ApiResponse({ status: 404, description: '会话不存在' })
  async getSession(@Param('id') id: string): Promise<AIChatSession> {
    return this.aiChatService.findSessionById(id);
  }

  @Get('providers')
  @Roles('admin', 'super_admin')
  @ApiOperation({
    summary: '获取AI提供商列表',
    description: '获取所有可用的AI提供商',
  })
  @ApiResponse({
    status: 200,
    description: '提供商列表',
    type: [AIProvider],
  })
  async getProviders(): Promise<AIProvider[]> {
    return this.aiChatService.getProviders();
  }

  @Get('knowledge-base')
  @ApiOperation({
    summary: '搜索知识库',
    description: '在知识库中搜索相关内容',
  })
  @ApiResponse({
    status: 200,
    description: '搜索结果',
    type: [AIKnowledgeBase],
  })
  async searchKnowledgeBase(
    @Query('query') query: string,
    @Query('category') category?: string,
    @Query('limit') limit = 10,
  ): Promise<AIKnowledgeBase[]> {
    return this.aiChatService.searchKnowledgeBasePublic(query, category, limit);
  }

  @Get('intents')
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: '获取意图列表', description: '获取所有定义的意图' })
  @ApiResponse({
    status: 200,
    description: '意图列表',
    type: [AIIntent],
  })
  async getIntents(): Promise<AIIntent[]> {
    return this.aiChatService.getIntents();
  }

  @Post('test-intent')
  @Roles('admin', 'super_admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '测试意图检测', description: '测试消息的意图检测' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: '测试消息' },
      },
      required: ['message'],
    },
  })
  @ApiResponse({
    status: 200,
    description: '意图检测结果',
    schema: {
      type: 'object',
      properties: {
        intent: { type: 'string', description: '检测到的意图' },
        confidence: { type: 'number', description: '置信度' },
        slots: { type: 'object', description: '槽位信息' },
        type: { type: 'string', description: '意图类型' },
      },
    },
  })
  async testIntentDetection(@Body('message') message: string) {
    return this.aiChatService.testIntentDetection(message);
  }

  @Post('session/:id/close')
  @Roles('admin', 'super_admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '关闭会话', description: '关闭指定的AI聊天会话' })
  @ApiResponse({ status: 200, description: '会话已关闭' })
  @ApiResponse({ status: 404, description: '会话不存在' })
  async closeSession(@Param('id') id: string): Promise<void> {
    await this.aiChatService.closeSession(id);
  }

  @Get('stats')
  @Roles('admin', 'super_admin')
  @ApiOperation({
    summary: '获取AI聊天统计',
    description: '获取AI聊天的使用统计信息',
  })
  @ApiResponse({
    status: 200,
    description: '统计信息',
    schema: {
      type: 'object',
      properties: {
        totalSessions: { type: 'number', description: '总会话数' },
        activeSessions: { type: 'number', description: '活跃会话数' },
        totalMessages: { type: 'number', description: '总消息数' },
        totalTokens: { type: 'number', description: '总token数' },
        averageResponseTime: {
          type: 'number',
          description: '平均响应时间(ms)',
        },
        successRate: { type: 'number', description: '成功率' },
        topIntents: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              intent: { type: 'string' },
              count: { type: 'number' },
              rate: { type: 'number' },
            },
          },
        },
        providerUsage: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              provider: { type: 'string' },
              count: { type: 'number' },
              rate: { type: 'number' },
            },
          },
        },
      },
    },
  })
  async getStats(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.aiChatService.getStats(startDate, endDate);
  }
}
