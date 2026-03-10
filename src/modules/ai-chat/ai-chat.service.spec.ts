import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { AIChatService } from './ai-chat.service';
import { AIChatSession } from './entities/ai-chat-session.entity';
import { AIProvider } from './entities/ai-provider.entity';
import { AIKnowledgeBase } from './entities/ai-knowledge-base.entity';
import { AIIntent } from './entities/ai-intent.entity';
import { AISkill } from './entities/ai-skill.entity';
import { MessageService } from '../message/message.service';
import { ConversationService } from '../conversation/conversation.service';
import { TranslationService } from '../translation/translation.service';
import { LogsService } from '../logs/logs.service';

describe('AIChatService', () => {
  let service: AIChatService;
  let sessionRepository: Repository<AIChatSession>;
  let providerRepository: Repository<AIProvider>;
  let knowledgeBaseRepository: Repository<AIKnowledgeBase>;
  let intentRepository: Repository<AIIntent>;
  let skillRepository: Repository<AISkill>;
  let configService: ConfigService;
  let messageService: MessageService;
  let conversationService: ConversationService;
  let translationService: TranslationService;
  let logsService: LogsService;

  const mockSessionRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    createQueryBuilder: jest.fn(() => ({
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn(),
    })),
  };

  const mockProviderRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockKnowledgeBaseRepository = {
    find: jest.fn(),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn(),
    })),
  };

  const mockIntentRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockSkillRepository = {
    find: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn(),
  };

  const mockMessageService = {
    createMessage: jest.fn(),
  };

  const mockConversationService = {
    findOrCreateConversation: jest.fn(),
  };

  const mockTranslationService = {
    translate: jest.fn(),
  };

  const mockLogsService = {
    createLog: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AIChatService,
        {
          provide: getRepositoryToken(AIChatSession),
          useValue: mockSessionRepository,
        },
        {
          provide: getRepositoryToken(AIProvider),
          useValue: mockProviderRepository,
        },
        {
          provide: getRepositoryToken(AIKnowledgeBase),
          useValue: mockKnowledgeBaseRepository,
        },
        {
          provide: getRepositoryToken(AIIntent),
          useValue: mockIntentRepository,
        },
        {
          provide: getRepositoryToken(AISkill),
          useValue: mockSkillRepository,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
        {
          provide: MessageService,
          useValue: mockMessageService,
        },
        {
          provide: ConversationService,
          useValue: mockConversationService,
        },
        {
          provide: TranslationService,
          useValue: mockTranslationService,
        },
        {
          provide: LogsService,
          useValue: mockLogsService,
        },
      ],
    }).compile();

    service = module.get<AIChatService>(AIChatService);
    sessionRepository = module.get<Repository<AIChatSession>>(getRepositoryToken(AIChatSession));
    providerRepository = module.get<Repository<AIProvider>>(getRepositoryToken(AIProvider));
    knowledgeBaseRepository = module.get<Repository<AIKnowledgeBase>>(getRepositoryToken(AIKnowledgeBase));
    intentRepository = module.get<Repository<AIIntent>>(getRepositoryToken(AIIntent));
    skillRepository = module.get<Repository<AISkill>>(getRepositoryToken(AISkill));
    configService = module.get<ConfigService>(ConfigService);
    messageService = module.get<MessageService>(MessageService);
    conversationService = module.get<ConversationService>(ConversationService);
    translationService = module.get<TranslationService>(TranslationService);
    logsService = module.get<LogsService>(LogsService);

    // 重置所有模拟
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findSessions', () => {
    it('should return sessions with filters and options', async () => {
      const mockSessions = [
        { id: '1', conversationId: 'conv1', userId: 'user1', status: 'active' },
        { id: '2', conversationId: 'conv2', userId: 'user2', status: 'completed' },
      ];

      // 模拟createQueryBuilder
      const mockQueryBuilder = {
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSessions),
      };

      mockSessionRepository.createQueryBuilder = jest.fn().mockReturnValue(mockQueryBuilder);

      const result = await service.findSessions(
        { status: 'active' },
        { limit: 10, offset: 0 }
      );

      expect(result).toEqual(mockSessions);
      expect(mockSessionRepository.createQueryBuilder).toHaveBeenCalledWith('session');
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith('session.status = :status', { status: 'active' });
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('session.createdAt', 'DESC');
      expect(mockQueryBuilder.skip).toHaveBeenCalledWith(0);
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(10);
    });

    it('should return sessions without filters', async () => {
      const mockSessions = [
        { id: '1', conversationId: 'conv1', userId: 'user1', status: 'active' },
      ];

      const mockQueryBuilder = {
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSessions),
      };

      mockSessionRepository.createQueryBuilder = jest.fn().mockReturnValue(mockQueryBuilder);

      const result = await service.findSessions();

      expect(result).toEqual(mockSessions);
      expect(mockSessionRepository.createQueryBuilder).toHaveBeenCalledWith('session');
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('session.createdAt', 'DESC');
      expect(mockQueryBuilder.skip).toHaveBeenCalledWith(0);
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(20); // 默认limit
    });
  });

  describe('findSessionById', () => {
    it('should return session by id', async () => {
      const mockSession = { id: '1', customerId: 'customer1', status: 'active' };

      mockSessionRepository.findOne.mockResolvedValue(mockSession);

      const result = await service.findSessionById('1');

      expect(result).toEqual(mockSession);
      expect(mockSessionRepository.findOne).toHaveBeenCalledWith({
        where: { id: '1' },
      });
    });

    it('should throw error if session not found', async () => {
      mockSessionRepository.findOne.mockResolvedValue(null);

      await expect(service.findSessionById('999')).rejects.toThrow('AI聊天会话不存在: 999');
    });
  });

  describe('getProviders', () => {
    it('should return all providers', async () => {
      const mockProviders = [
        { id: '1', name: 'OpenAI', type: 'openai', status: 'active' },
        { id: '2', name: 'Azure OpenAI', type: 'azure_openai', status: 'active' },
      ];

      mockProviderRepository.find.mockResolvedValue(mockProviders);

      const result = await service.getProviders();

      expect(result).toEqual(mockProviders);
      expect(mockProviderRepository.find).toHaveBeenCalledWith({
        where: { status: 'active' },
        order: { priority: 'ASC', name: 'ASC' },
      });
    });
  });

  describe('getIntents', () => {
    it('should return all intents', async () => {
      const mockIntents = [
        { id: '1', name: '问候', type: 'greeting', patterns: ['你好', '您好'] },
        { id: '2', name: '查询订单', type: 'order_query', patterns: ['我的订单', '订单状态'] },
      ];

      mockIntentRepository.find.mockResolvedValue(mockIntents);

      const result = await service.getIntents();

      expect(result).toEqual(mockIntents);
      expect(mockIntentRepository.find).toHaveBeenCalledWith({
        order: { name: 'ASC' },
      });
    });
  });

  describe('closeSession', () => {
    it('should close session successfully', async () => {
      const mockSession = { id: '1', status: 'active', completedAt: null };

      mockSessionRepository.findOne.mockResolvedValue(mockSession);
      mockSessionRepository.update.mockResolvedValue({ affected: 1 });

      await service.closeSession('1');

      expect(mockSessionRepository.findOne).toHaveBeenCalledWith({
        where: { id: '1' },
      });
      expect(mockSessionRepository.update).toHaveBeenCalledWith(
        '1',
        {
          status: 'completed',
          isActive: false,
          completedAt: expect.any(Date)
        },
      );
    });

    it('should throw error if session not found', async () => {
      mockSessionRepository.findOne.mockResolvedValue(null);

      await expect(service.closeSession('999')).rejects.toThrow('AI聊天会话不存在: 999');
    });
  });

  describe('searchKnowledgeBasePublic', () => {
    it('should search knowledge base with query', async () => {
      const mockResults = [
        { id: '1', title: '如何退货', content: '退货流程说明...', relevance: 0.8 },
        { id: '2', title: '退款政策', content: '退款条件说明...', relevance: 0.6 },
      ];

      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockResults),
      };

      mockKnowledgeBaseRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      const result = await service.searchKnowledgeBasePublic('退货', undefined, 10);

      expect(result).toEqual(mockResults);
      expect(mockKnowledgeBaseRepository.createQueryBuilder).toHaveBeenCalled();
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('kb.status = :status', { status: 'published' });
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        '(kb.title LIKE :query OR kb.content LIKE :query)',
        { query: '%退货%' },
      );
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('kb.priority', 'DESC');
      expect(mockQueryBuilder.addOrderBy).toHaveBeenCalledWith('kb.updatedAt', 'DESC');
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(10);
    });
  });
});