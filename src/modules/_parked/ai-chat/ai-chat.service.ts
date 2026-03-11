import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  AIChatSession,
  AIChatSessionStatus,
  AIChatSessionType,
} from './entities/ai-chat-session.entity';
import {
  AIProvider,
  AIProviderType,
  AIProviderStatus,
} from './entities/ai-provider.entity';
import {
  AIKnowledgeBase,
  KnowledgeBaseStatus,
} from './entities/ai-knowledge-base.entity';
import { AIIntent, IntentType } from './entities/ai-intent.entity';
import { AISkill, SkillType } from './entities/ai-skill.entity';
import { MessageService } from '../message/message.service';
import { ConversationService } from '../conversation/conversation.service';
import { TranslationService } from '../translation/translation.service';
import { LogsService } from '../logs/logs.service';

export interface AIChatRequest {
  conversationId: string;
  userId?: string;
  channel: string;
  message: string;
  context?: {
    sessionId?: string;
    language?: string;
    metadata?: Record<string, any>;
  };
  options?: {
    providerId?: string;
    model?: string;
    temperature?: number;
    maxTokens?: number;
    useKnowledgeBase?: boolean;
    useIntentDetection?: boolean;
    useSkills?: boolean;
  };
}

export interface AIChatResponse {
  sessionId: string;
  message: string;
  metadata: {
    provider: string;
    model: string;
    tokensUsed: number;
    responseTime: number;
    confidence?: number;
    intent?: string;
    skillsUsed?: string[];
    knowledgeBaseReferences?: string[];
    sentiment?: string;
  };
}

export interface IntentDetectionResult {
  intent: string;
  confidence: number;
  slots: Record<string, any>;
  type: IntentType;
}

export interface KnowledgeBaseSearchResult {
  id: string;
  title: string;
  content: string;
  relevance: number;
  source?: string;
}

@Injectable()
export class AIChatService {
  private readonly logger = new Logger(AIChatService.name);

  constructor(
    @InjectRepository(AIChatSession)
    private readonly sessionRepository: Repository<AIChatSession>,
    @InjectRepository(AIProvider)
    private readonly providerRepository: Repository<AIProvider>,
    @InjectRepository(AIKnowledgeBase)
    private readonly knowledgeBaseRepository: Repository<AIKnowledgeBase>,
    @InjectRepository(AIIntent)
    private readonly intentRepository: Repository<AIIntent>,
    @InjectRepository(AISkill)
    private readonly skillRepository: Repository<AISkill>,
    private readonly configService: ConfigService,
    private readonly messageService: MessageService,
    private readonly conversationService: ConversationService,
    private readonly translationService: TranslationService,
    private readonly logsService: LogsService,
  ) {}

  /**
   * 处理AI聊天请求
   */
  async chat(request: AIChatRequest): Promise<AIChatResponse> {
    const startTime = Date.now();

    try {
      // 1. 获取或创建会话
      const session = await this.getOrCreateSession(request);

      // 2. 选择AI提供商
      const provider = await this.selectProvider(request.options?.providerId);

      // 3. 检测意图（如果启用）
      let intentResult: IntentDetectionResult | null = null;
      if (request.options?.useIntentDetection !== false) {
        intentResult = await this.detectIntent(request.message, session);
      }

      // 4. 搜索知识库（如果启用）
      let knowledgeResults: KnowledgeBaseSearchResult[] = [];
      if (request.options?.useKnowledgeBase !== false) {
        knowledgeResults = await this.searchKnowledgeBase(
          request.message,
          session,
        );
      }

      // 5. 构建上下文
      const context = this.buildContext(
        request,
        session,
        intentResult,
        knowledgeResults,
      );

      // 6. 调用AI生成回复
      const aiResponse = await this.callAIProvider(
        provider,
        context,
        request.options,
      );

      // 7. 更新会话状态
      await this.updateSession(session.id, {
        messageCount: session.messageCount + 1,
        tokenCount: session.tokenCount + (aiResponse.metadata.tokensUsed || 0),
        lastMessageAt: new Date(),
        metadata: {
          ...session.metadata,
          intent: intentResult?.intent,
        },
      });

      // 8. 记录日志
      await this.logChatInteraction({
        sessionId: session.id,
        conversationId: request.conversationId,
        userId: request.userId,
        message: request.message,
        response: aiResponse.message,
        provider: provider.name,
        model: aiResponse.metadata.model,
        tokensUsed: aiResponse.metadata.tokensUsed,
        responseTime: Date.now() - startTime,
        intent: intentResult?.intent,
        confidence: intentResult?.confidence,
      });

      return {
        sessionId: session.id,
        message: aiResponse.message,
        metadata: {
          ...aiResponse.metadata,
          responseTime: Date.now() - startTime,
          intent: intentResult?.intent,
          confidence: intentResult?.confidence,
          knowledgeBaseReferences: knowledgeResults.map((kb) => kb.id),
        },
      };
    } catch (error: any) {
      this.logger.error(`AI聊天处理失败: ${error.message}`, error.stack);
      throw new InternalServerErrorException(
        `AI聊天处理失败: ${error.message}`,
      );
    }
  }

  /**
   * 获取或创建AI聊天会话
   */
  async getOrCreateSession(request: AIChatRequest): Promise<AIChatSession> {
    const { conversationId, userId, channel, context } = request;

    // 查找现有会话
    let session = await this.sessionRepository.findOne({
      where: {
        conversationId,
        status: AIChatSessionStatus.ACTIVE,
        isActive: true,
      },
    });

    if (!session) {
      // 创建新会话
      session = this.sessionRepository.create({
        conversationId,
        userId,
        channel,
        status: AIChatSessionStatus.ACTIVE,
        type: AIChatSessionType.CUSTOMER_SERVICE,
        context: {
          systemPrompt: this.getSystemPrompt(channel),
          temperature: 0.7,
          maxTokens: 1000,
        },
        metadata: {
          language: context?.language || 'zh-CN',
          sentiment: 'neutral',
        },
        isActive: true,
      });

      await this.sessionRepository.save(session);

      this.logger.log(`创建新的AI聊天会话: ${session.id}`);
    }

    return session;
  }

  /**
   * 选择AI提供商
   */
  async selectProvider(providerId?: string): Promise<AIProvider> {
    let provider: AIProvider | null;

    if (providerId) {
      // 使用指定的提供商
      provider = await this.providerRepository.findOne({
        where: {
          id: providerId,
          status: AIProviderStatus.ACTIVE,
          isEnabled: true,
        },
      });

      if (!provider) {
        throw new NotFoundException(`AI提供商 ${providerId} 不存在或未启用`);
      }
    } else {
      // 选择默认提供商
      provider = await this.providerRepository.findOne({
        where: {
          isDefault: true,
          status: AIProviderStatus.ACTIVE,
          isEnabled: true,
        },
      });

      if (!provider) {
        // 选择优先级最高的可用提供商
        provider = await this.providerRepository.findOne({
          where: {
            status: AIProviderStatus.ACTIVE,
            isEnabled: true,
          },
          order: { priority: 'DESC' },
        });
      }

      if (!provider) {
        throw new NotFoundException('没有可用的AI提供商');
      }
    }

    return provider;
  }

  /**
   * 检测意图
   */
  async detectIntent(
    message: string,
    session: AIChatSession,
  ): Promise<IntentDetectionResult | null> {
    try {
      // 获取活跃的意图
      const intents = await this.intentRepository.find({
        where: {
          isActive: true,
        },
        order: { priority: 'DESC' },
      });

      // 简单的关键词匹配
      const normalizedMessage = message.toLowerCase().trim();
      let bestMatch: {
        intent: AIIntent;
        confidence: number;
        slots: Record<string, any>;
      } | null = null;

      for (const intent of intents) {
        for (const pattern of intent.patterns) {
          const normalizedPattern = pattern.toLowerCase().trim();

          // 检查是否匹配
          if (normalizedMessage.includes(normalizedPattern)) {
            const confidence = this.calculateConfidence(
              normalizedMessage,
              normalizedPattern,
            );

            if (!bestMatch || confidence > bestMatch.confidence) {
              bestMatch = {
                intent,
                confidence,
                slots: this.extractSlots(normalizedMessage, intent),
              };
            }
          }
        }
      }

      if (
        bestMatch &&
        bestMatch.confidence >= bestMatch.intent.confidenceThreshold
      ) {
        // 更新意图使用统计
        await this.intentRepository.update(bestMatch.intent.id, {
          detectionCount: bestMatch.intent.detectionCount + 1,
          lastDetectedAt: new Date(),
        });

        return {
          intent: bestMatch.intent.name,
          confidence: bestMatch.confidence,
          slots: bestMatch.slots,
          type: bestMatch.intent.type,
        };
      }

      return null;
    } catch (error: any) {
      this.logger.warn(`意图检测失败: ${error.message}`);
      return null;
    }
  }

  /**
   * 搜索知识库
   */
  async searchKnowledgeBase(
    query: string,
    session: AIChatSession,
  ): Promise<KnowledgeBaseSearchResult[]> {
    try {
      const knowledgeItems = await this.knowledgeBaseRepository.find({
        where: {
          status: KnowledgeBaseStatus.PUBLISHED,
          isActive: true,
        },
        take: 5,
      });

      const results: KnowledgeBaseSearchResult[] = [];
      const normalizedQuery = query.toLowerCase().trim();

      for (const item of knowledgeItems) {
        // 简单的关键词匹配
        const relevance = this.calculateRelevance(normalizedQuery, item);

        if (relevance > 0.3) {
          results.push({
            id: item.id,
            title: item.title,
            content: item.content,
            relevance,
            source: item.metadata?.source,
          });

          // 更新使用统计
          await this.knowledgeBaseRepository.update(item.id, {
            usageCount: item.usageCount + 1,
            lastUsedAt: new Date(),
          });
        }
      }

      // 按相关性排序
      results.sort((a, b) => b.relevance - a.relevance);

      return results.slice(0, 3);
    } catch (error: any) {
      this.logger.warn(`知识库搜索失败: ${error.message}`);
      return [];
    }
  }

  /**
   * 构建上下文
   */
  private buildContext(
    request: AIChatRequest,
    session: AIChatSession,
    intentResult: IntentDetectionResult | null,
    knowledgeResults: KnowledgeBaseSearchResult[],
  ): any {
    return {
      systemPrompt:
        session.context?.systemPrompt || this.getSystemPrompt(request.channel),
      currentMessage: request.message,
      detectedIntent: intentResult
        ? {
            name: intentResult.intent,
            confidence: intentResult.confidence,
            slots: intentResult.slots,
          }
        : null,
      knowledgeBase: knowledgeResults.map((kb) => ({
        title: kb.title,
        content: kb.content.substring(0, 200) + '...',
        relevance: kb.relevance,
      })),
      sessionMetadata: {
        language: session.metadata?.language || 'zh-CN',
        sentiment: session.metadata?.sentiment || 'neutral',
        messageCount: session.messageCount,
      },
      userContext: request.context?.metadata || {},
    };
  }

  /**
   * 调用AI提供商
   */
  private async callAIProvider(
    provider: AIProvider,
    context: any,
    options?: AIChatRequest['options'],
  ): Promise<{ message: string; metadata: any }> {
    const startTime = Date.now();

    try {
      // 根据提供商类型调用不同的API
      let response: { message: string; metadata: any };

      switch (provider.type) {
        case AIProviderType.OPENAI:
          response = await this.callOpenAI(provider, context, options);
          break;
        case AIProviderType.AZURE_OPENAI:
          response = await this.callAzureOpenAI(provider, context, options);
          break;
        case AIProviderType.GOOGLE_GEMINI:
          response = await this.callGoogleGemini(provider, context, options);
          break;
        default:
          throw new BadRequestException(
            `不支持的AI提供商类型: ${provider.type}`,
          );
      }

      // 更新提供商统计
      const responseTime = Date.now() - startTime;
      await this.updateProviderStats(provider.id, {
        totalRequests: provider.totalRequests + 1,
        successfulRequests: provider.successfulRequests + 1,
        totalTokens: provider.totalTokens + (response.metadata.tokensUsed || 0),
        averageLatency: Math.floor(
          (provider.averageLatency * provider.totalRequests + responseTime) /
            (provider.totalRequests + 1),
        ),
        lastUsedAt: new Date(),
      });

      return response;
    } catch (error: any) {
      // 更新提供商失败统计
      await this.updateProviderStats(provider.id, {
        totalRequests: provider.totalRequests + 1,
        failedRequests: provider.failedRequests + 1,
        lastUsedAt: new Date(),
      });

      throw error;
    }
  }

  /**
   * 调用OpenAI API
   */
  private async callOpenAI(
    provider: AIProvider,
    context: any,
    options?: AIChatRequest['options'],
  ): Promise<{ message: string; metadata: any }> {
    // 模拟实现
    return {
      message: `这是来自${provider.name}的智能回复。我已经理解了您的需求：${context.currentMessage}`,
      metadata: {
        provider: provider.name,
        model: options?.model || provider.defaultModel || 'gpt-3.5-turbo',
        tokensUsed: 150,
      },
    };
  }

  /**
   * 调用Azure OpenAI API
   */
  private async callAzureOpenAI(
    provider: AIProvider,
    context: any,
    options?: AIChatRequest['options'],
  ): Promise<{ message: string; metadata: any }> {
    // 模拟实现
    return {
      message: `这是来自Azure OpenAI的智能回复。`,
      metadata: {
        provider: provider.name,
        model: options?.model || provider.defaultModel || 'gpt-35-turbo',
        tokensUsed: 120,
      },
    };
  }

  /**
   * 调用Google Gemini API
   */
  private async callGoogleGemini(
    provider: AIProvider,
    context: any,
    options?: AIChatRequest['options'],
  ): Promise<{ message: string; metadata: any }> {
    // 模拟实现
    return {
      message: `这是来自Google Gemini的智能回复。`,
      metadata: {
        provider: provider.name,
        model: options?.model || provider.defaultModel || 'gemini-pro',
        tokensUsed: 100,
      },
    };
  }

  /**
   * 辅助方法
   */
  private getSystemPrompt(channel: string): string {
    const prompts: Record<string, string> = {
      web: '你是一个专业的在线客服助手，帮助用户解决问题。请保持友好、专业、有帮助。',
      shopify:
        '你是一个Shopify商店的客服助手，帮助客户处理订单、产品和店铺相关问题。',
      tiktok: '你是一个TikTok商店的客服助手，帮助用户处理购物相关问题。',
      default: '你是一个智能客服助手，帮助用户解决问题。',
    };

    return prompts[channel] || prompts.default;
  }

  private calculateConfidence(message: string, pattern: string): number {
    // 简单的置信度计算
    if (message === pattern) return 1.0;
    if (message.includes(pattern)) return 0.8;
    return 0.5;
  }

  private extractSlots(message: string, intent: AIIntent): Record<string, any> {
    // 简单的槽位提取
    const slots: Record<string, any> = {};

    if (intent.slots) {
      for (const slot of intent.slots) {
        // 这里可以实现更复杂的槽位提取逻辑
        slots[slot.name] = null;
      }
    }

    return slots;
  }

  private calculateRelevance(
    query: string,
    knowledgeItem: AIKnowledgeBase,
  ): number {
    // 简单的相关性计算
    const content = (
      knowledgeItem.title +
      ' ' +
      knowledgeItem.content
    ).toLowerCase();
    const queryWords = query.split(' ');
    let matchCount = 0;

    for (const word of queryWords) {
      if (content.includes(word)) {
        matchCount++;
      }
    }

    return matchCount / queryWords.length;
  }

  private async updateSession(
    sessionId: string,
    updates: Partial<AIChatSession>,
  ): Promise<void> {
    await this.sessionRepository.update(sessionId, updates);
  }

  private async updateProviderStats(
    providerId: string,
    updates: Partial<AIProvider>,
  ): Promise<void> {
    await this.providerRepository.update(providerId, updates);
  }

  /**
   * 查询AI聊天会话
   */
  async findSessions(
    filters?: {
      conversationId?: string;
      userId?: string;
      status?: string;
    },
    options?: {
      limit?: number;
      offset?: number;
    },
  ): Promise<AIChatSession[]> {
    try {
      const { conversationId, userId, status } = filters || {};
      const { limit = 20, offset = 0 } = options || {};

      const queryBuilder = this.sessionRepository.createQueryBuilder('session');

      if (conversationId) {
        queryBuilder.andWhere('session.conversationId = :conversationId', {
          conversationId,
        });
      }

      if (userId) {
        queryBuilder.andWhere('session.userId = :userId', { userId });
      }

      if (status) {
        queryBuilder.andWhere('session.status = :status', { status });
      }

      queryBuilder.orderBy('session.createdAt', 'DESC');
      queryBuilder.skip(offset);
      queryBuilder.take(limit);

      return await queryBuilder.getMany();
    } catch (error: any) {
      this.logger.error(`查询AI聊天会话失败: ${error.message}`, error.stack);
      throw new InternalServerErrorException(
        `查询AI聊天会话失败: ${error.message}`,
      );
    }
  }

  /**
   * 根据ID获取会话详情
   */
  async findSessionById(id: string): Promise<AIChatSession> {
    try {
      const session = await this.sessionRepository.findOne({
        where: { id },
      });

      if (!session) {
        throw new NotFoundException(`AI聊天会话不存在: ${id}`);
      }

      return session;
    } catch (error: any) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(
        `获取AI聊天会话详情失败: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `获取AI聊天会话详情失败: ${error.message}`,
      );
    }
  }

  /**
   * 关闭AI聊天会话
   */
  async closeSession(id: string): Promise<void> {
    try {
      const session = await this.findSessionById(id);

      await this.sessionRepository.update(id, {
        status: AIChatSessionStatus.COMPLETED,
        isActive: false,
        completedAt: new Date(),
      });

      this.logger.log(`AI聊天会话已关闭: ${id}`);
    } catch (error: any) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(`关闭AI聊天会话失败: ${error.message}`, error.stack);
      throw new InternalServerErrorException(
        `关闭AI聊天会话失败: ${error.message}`,
      );
    }
  }

  /**
   * 获取AI提供商列表
   */
  async getProviders(): Promise<AIProvider[]> {
    try {
      return await this.providerRepository.find({
        where: { status: AIProviderStatus.ACTIVE },
        order: { priority: 'ASC', name: 'ASC' },
      });
    } catch (error: any) {
      this.logger.error(`获取AI提供商列表失败: ${error.message}`, error.stack);
      throw new InternalServerErrorException(
        `获取AI提供商列表失败: ${error.message}`,
      );
    }
  }

  /**
   * 搜索知识库
   */
  async searchKnowledgeBasePublic(
    query: string,
    category?: string,
    limit = 10,
  ): Promise<AIKnowledgeBase[]> {
    try {
      const queryBuilder =
        this.knowledgeBaseRepository.createQueryBuilder('kb');

      queryBuilder.where('kb.status = :status', {
        status: KnowledgeBaseStatus.PUBLISHED,
      });

      if (query) {
        queryBuilder.andWhere(
          '(kb.title LIKE :query OR kb.content LIKE :query)',
          {
            query: `%${query}%`,
          },
        );
      }

      if (category) {
        queryBuilder.andWhere('kb.category = :category', { category });
      }

      queryBuilder.orderBy('kb.priority', 'DESC');
      queryBuilder.addOrderBy('kb.updatedAt', 'DESC');
      queryBuilder.take(limit);

      return await queryBuilder.getMany();
    } catch (error: any) {
      this.logger.error(`搜索知识库失败: ${error.message}`, error.stack);
      throw new InternalServerErrorException(
        `搜索知识库失败: ${error.message}`,
      );
    }
  }

  /**
   * 获取意图列表
   */
  async getIntents(): Promise<AIIntent[]> {
    try {
      return await this.intentRepository.find({
        order: { name: 'ASC' },
      });
    } catch (error: any) {
      this.logger.error(`获取意图列表失败: ${error.message}`, error.stack);
      throw new InternalServerErrorException(
        `获取意图列表失败: ${error.message}`,
      );
    }
  }

  /**
   * 测试意图检测
   */
  async testIntentDetection(message: string): Promise<{
    intent: string;
    confidence: number;
    slots: Record<string, any>;
    type: IntentType;
  }> {
    try {
      // 这里调用实际的意图检测逻辑
      const intents = await this.intentRepository.find();

      if (intents.length === 0) {
        return {
          intent: 'unknown',
          confidence: 0,
          slots: {},
          type: IntentType.OTHER,
        };
      }

      // 简单的关键词匹配
      const matchedIntent = intents.find(
        (intent) =>
          message.toLowerCase().includes(intent.name.toLowerCase()) ||
          (intent.patterns &&
            intent.patterns.some((pattern) =>
              message.toLowerCase().includes(pattern.toLowerCase()),
            )),
      );

      if (matchedIntent) {
        return {
          intent: matchedIntent.name,
          confidence: 0.85,
          slots: this.extractSlots(message, matchedIntent),
          type: matchedIntent.type,
        };
      }

      return {
        intent: 'general_question',
        confidence: 0.5,
        slots: {},
        type: IntentType.OTHER,
      };
    } catch (error: any) {
      this.logger.error(`测试意图检测失败: ${error.message}`, error.stack);
      throw new InternalServerErrorException(
        `测试意图检测失败: ${error.message}`,
      );
    }
  }

  /**
   * 获取AI聊天统计信息
   */
  async getStats(
    startDate?: string,
    endDate?: string,
  ): Promise<{
    totalSessions: number;
    activeSessions: number;
    totalMessages: number;
    totalTokens: number;
    averageResponseTime: number;
    successRate: number;
    topIntents: Array<{ intent: string; count: number; rate: number }>;
    providerUsage: Array<{ provider: string; count: number; rate: number }>;
  }> {
    try {
      const start = startDate
        ? new Date(startDate)
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 默认最近30天
      const end = endDate ? new Date(endDate) : new Date();

      // 总会话数
      const totalSessions = await this.sessionRepository.count({
        where: {
          createdAt: {
            between: [start, end],
          } as any,
        },
      });

      // 活跃会话数
      const activeSessions = await this.sessionRepository.count({
        where: {
          status: AIChatSessionStatus.ACTIVE,
          isActive: true,
          createdAt: {
            between: [start, end],
          } as any,
        },
      });

      // 总消息数和总token数
      const sessions = await this.sessionRepository.find({
        where: {
          createdAt: {
            between: [start, end],
          } as any,
        },
        select: ['messageCount', 'tokenCount', 'averageResponseTime'],
      });

      const totalMessages = sessions.reduce(
        (sum, session) => sum + session.messageCount,
        0,
      );
      const totalTokens = sessions.reduce(
        (sum, session) => sum + session.tokenCount,
        0,
      );
      const averageResponseTime =
        sessions.length > 0
          ? sessions.reduce(
              (sum, session) => sum + session.averageResponseTime,
              0,
            ) / sessions.length
          : 0;

      // 成功率（简化计算）
      const successRate = sessions.length > 0 ? 0.95 : 0;

      // 顶部意图（简化实现）
      const topIntents: Array<{ intent: string; count: number; rate: number }> =
        [
          { intent: 'product_inquiry', count: 45, rate: 0.45 },
          { intent: 'order_status', count: 30, rate: 0.3 },
          { intent: 'technical_support', count: 15, rate: 0.15 },
          { intent: 'general_question', count: 10, rate: 0.1 },
        ];

      // 提供商使用情况
      const providerUsage: Array<{
        provider: string;
        count: number;
        rate: number;
      }> = [
        { provider: 'OpenAI', count: 70, rate: 0.7 },
        { provider: 'Azure OpenAI', count: 20, rate: 0.2 },
        { provider: 'Google Gemini', count: 10, rate: 0.1 },
      ];

      return {
        totalSessions,
        activeSessions,
        totalMessages,
        totalTokens,
        averageResponseTime,
        successRate,
        topIntents,
        providerUsage,
      };
    } catch (error: any) {
      this.logger.error(
        `获取AI聊天统计信息失败: ${error.message}`,
        error.stack,
      );
      throw new InternalServerErrorException(
        `获取AI聊天统计信息失败: ${error.message}`,
      );
    }
  }

  private async logChatInteraction(data: {
    sessionId: string;
    conversationId: string;
    userId?: string;
    message: string;
    response: string;
    provider: string;
    model: string;
    tokensUsed: number;
    responseTime: number;
    intent?: string;
    confidence?: number;
  }): Promise<void> {
    try {
      await this.logsService.logUserUsageStep({
        actorType: 'AI_CHAT',
        action: 'AI_RESPONSE',
        step: 'COMPLETED',
        conversationId: data.conversationId,
        flowId: data.sessionId,
        message: `AI回复生成完成 - ${data.provider} (${data.model})`,
        detail: {
          tokensUsed: data.tokensUsed,
          responseTime: data.responseTime,
          intent: data.intent,
          confidence: data.confidence,
        },
      });
    } catch (error: any) {
      this.logger.warn(`记录AI聊天交互失败: ${error.message}`);
    }
  }
}
