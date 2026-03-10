import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AgentService } from './agent.service';
import { Agent } from './entities/agent.entity';
import { AgentSkill } from './entities/agent-skill.entity';
import { AgentAssignment } from './entities/agent-assignment.entity';
import { AgentPerformance } from './entities/agent-performance.entity';
import { TranslationService } from '../translation/translation.service';
import { LogsService } from '../logs/logs.service';
import { AgentStatus, AgentRole, AgentType } from './entities/agent.entity';
import { SkillLevel } from './entities/agent-skill.entity';
import { AssignmentStatus, AssignmentType } from './entities/agent-assignment.entity';
import { PerformancePeriod } from './entities/agent-performance.entity';

describe('AgentService', () => {
  let service: AgentService;
  let agentRepository: Repository<Agent>;
  let agentSkillRepository: Repository<AgentSkill>;
  let agentAssignmentRepository: Repository<AgentAssignment>;
  let agentPerformanceRepository: Repository<AgentPerformance>;
  let translationService: TranslationService;
  let logsService: LogsService;

  const mockAgentRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    findAndCount: jest.fn(),
    remove: jest.fn(),
  };

  const mockAgentSkillRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    remove: jest.fn(),
  };

  const mockAgentAssignmentRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
  };

  const mockAgentPerformanceRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
  };

  const mockTranslationService = {
    translate: jest.fn(),
  };

  const mockLogsService = {
    logUserUsageStep: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AgentService,
        {
          provide: getRepositoryToken(Agent),
          useValue: mockAgentRepository,
        },
        {
          provide: getRepositoryToken(AgentSkill),
          useValue: mockAgentSkillRepository,
        },
        {
          provide: getRepositoryToken(AgentAssignment),
          useValue: mockAgentAssignmentRepository,
        },
        {
          provide: getRepositoryToken(AgentPerformance),
          useValue: mockAgentPerformanceRepository,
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

    service = module.get<AgentService>(AgentService);
    agentRepository = module.get<Repository<Agent>>(getRepositoryToken(Agent));
    agentSkillRepository = module.get<Repository<AgentSkill>>(getRepositoryToken(AgentSkill));
    agentAssignmentRepository = module.get<Repository<AgentAssignment>>(getRepositoryToken(AgentAssignment));
    agentPerformanceRepository = module.get<Repository<AgentPerformance>>(getRepositoryToken(AgentPerformance));
    translationService = module.get<TranslationService>(TranslationService);
    logsService = module.get<LogsService>(LogsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createAgent', () => {
    it('should create an agent successfully', async () => {
      const agentData = {
        username: 'testagent',
        email: 'test@example.com',
        displayName: 'Test Agent',
        role: AgentRole.AGENT,
        type: AgentType.HUMAN,
        maxConcurrentConversations: 5,
        skills: ['customer_service', 'technical_support'],
        metadata: { department: 'support' },
      };

      const mockAgent = {
        id: 'agent-123',
        ...agentData,
        status: AgentStatus.OFFLINE,
        currentConversations: 0,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockAgentRepository.create.mockReturnValue(mockAgent);
      mockAgentRepository.save.mockResolvedValue(mockAgent);
      mockAgentSkillRepository.save.mockResolvedValue([]);

      const result = await service.createAgent(agentData);

      expect(result).toEqual(mockAgent);
      expect(mockAgentRepository.create).toHaveBeenCalledWith({
        username: 'testagent',
        email: 'test@example.com',
        displayName: 'Test Agent',
        role: AgentRole.AGENT,
        type: AgentType.HUMAN,
        status: AgentStatus.OFFLINE,
        maxConcurrentConversations: 5,
        metadata: { department: 'support' },
      });
      expect(mockAgentRepository.save).toHaveBeenCalledWith(mockAgent);
    });

    it('should create agent without skills if not provided', async () => {
      const agentData = {
        username: 'testagent',
        email: 'test@example.com',
      };

      const mockAgent = {
        id: 'agent-123',
        ...agentData,
        displayName: 'testagent',
        role: AgentRole.AGENT,
        type: AgentType.HUMAN,
        status: AgentStatus.OFFLINE,
        maxConcurrentConversations: 5,
        currentConversations: 0,
        isActive: true,
        metadata: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockAgentRepository.create.mockReturnValue(mockAgent);
      mockAgentRepository.save.mockResolvedValue(mockAgent);

      const result = await service.createAgent(agentData);

      expect(result).toEqual(mockAgent);
      expect(mockAgentSkillRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('getAgent', () => {
    it('should return agent by id', async () => {
      const mockAgent = {
        id: 'agent-123',
        username: 'testagent',
        email: 'test@example.com',
        status: AgentStatus.ONLINE,
      };

      mockAgentRepository.findOne.mockResolvedValue(mockAgent);

      const result = await service.getAgent('agent-123');

      expect(result).toEqual(mockAgent);
      expect(mockAgentRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'agent-123' },
        relations: ['skills', 'assignments', 'performances'],
      });
    });

    it('should throw NotFoundException if agent not found', async () => {
      mockAgentRepository.findOne.mockResolvedValue(null);

      await expect(service.getAgent('non-existent')).rejects.toThrow(
        'Agent with ID non-existent not found',
      );
    });
  });

  describe('listAgents', () => {
    it('should return agents with filters', async () => {
      const mockAgents = [
        { id: 'agent-1', username: 'agent1', status: AgentStatus.ONLINE },
        { id: 'agent-2', username: 'agent2', status: AgentStatus.ONLINE },
      ];

      mockAgentRepository.findAndCount.mockResolvedValue([mockAgents, 2]);

      const result = await service.listAgents({
        status: AgentStatus.ONLINE,
        skip: 0,
        take: 10,
      });

      expect(result.agents).toEqual(mockAgents);
      expect(result.total).toBe(2);
      expect(mockAgentRepository.findAndCount).toHaveBeenCalledWith({
        where: { status: AgentStatus.ONLINE },
        relations: ['skills'],
        skip: 0,
        take: 10,
        order: { createdAt: 'DESC' },
      });
    });
  });

  describe('setAgentStatus', () => {
    it('should update agent status and record heartbeat if online', async () => {
      const mockAgent = {
        id: 'agent-123',
        username: 'testagent',
        status: AgentStatus.OFFLINE,
        lastSeenAt: null,
        lastActiveAt: null,
      };

      const updatedAgent = {
        ...mockAgent,
        status: AgentStatus.ONLINE,
        lastSeenAt: expect.any(Date),
        lastActiveAt: expect.any(Date),
      };

      mockAgentRepository.findOne.mockResolvedValue(mockAgent);
      mockAgentRepository.save.mockResolvedValue(updatedAgent);

      const result = await service.setAgentStatus('agent-123', AgentStatus.ONLINE);

      expect(result).toEqual(updatedAgent);
      expect(mockAgentRepository.save).toHaveBeenCalledWith(updatedAgent);
    });
  });

  describe('getAvailableAgents', () => {
    it('should return online and active agents sorted by current conversations', async () => {
      const mockAgents = [
        { id: 'agent-1', username: 'agent1', currentConversations: 0 },
        { id: 'agent-2', username: 'agent2', currentConversations: 1 },
      ];

      mockAgentRepository.find.mockResolvedValue(mockAgents);

      const result = await service.getAvailableAgents();

      expect(result).toEqual(mockAgents);
      expect(mockAgentRepository.find).toHaveBeenCalledWith({
        where: {
          status: AgentStatus.ONLINE,
          isActive: true,
        },
        relations: ['skills'],
        order: { currentConversations: 'ASC' },
      });
    });
  });

  describe('assignTask', () => {
    it('should assign task to agent', async () => {
      const mockAgent = {
        id: 'agent-123',
        username: 'testagent',
        currentConversations: 0,
        maxConcurrentConversations: 5,
        displayName: 'Test Agent',
      };

      const mockAssignment = {
        id: 'assignment-123',
        agentId: 'agent-123',
        conversationId: 'conv-456',
        type: AssignmentType.CONVERSATION,
        status: AssignmentStatus.PENDING,
        priority: 1,
        metadata: {},
        assignedAt: expect.any(Date),
      };

      mockAgentRepository.findOne.mockResolvedValue(mockAgent);
      mockAgentAssignmentRepository.create.mockReturnValue(mockAssignment);
      mockAgentRepository.save.mockResolvedValue({ ...mockAgent, currentConversations: 1 });
      mockAgentAssignmentRepository.save.mockResolvedValue(mockAssignment);

      const result = await service.assignTask({
        agentId: 'agent-123',
        conversationId: 'conv-456',
        type: AssignmentType.CONVERSATION,
        priority: 1,
      });

      expect(result).toEqual(mockAssignment);
      expect(mockAgentAssignmentRepository.create).toHaveBeenCalledWith({
        agentId: 'agent-123',
        conversationId: 'conv-456',
        type: AssignmentType.CONVERSATION,
        status: AssignmentStatus.PENDING,
        priority: 1,
        metadata: {},
        assignedAt: expect.any(Date),
      });
    });

    it('should throw BadRequestException if agent has reached max concurrent conversations', async () => {
      const mockAgent = {
        id: 'agent-123',
        username: 'testagent',
        currentConversations: 5,
        maxConcurrentConversations: 5,
        displayName: 'Test Agent',
      };

      mockAgentRepository.findOne.mockResolvedValue(mockAgent);

      await expect(
        service.assignTask({
          agentId: 'agent-123',
          conversationId: 'conv-456',
        }),
      ).rejects.toThrow(
        'Agent Test Agent has reached maximum concurrent conversations (5)',
      );
    });
  });

  describe('findBestAgentForTask', () => {
    it('should return agent with matching skills', async () => {
      const mockAgents = [
        {
          id: 'agent-1',
          username: 'agent1',
          currentConversations: 0,
          maxConcurrentConversations: 5,
          skills: [
            { id: 'skill-1', name: 'customer_service', level: SkillLevel.ADVANCED },
            { id: 'skill-2', name: 'technical_support', level: SkillLevel.INTERMEDIATE },
          ],
        },
        {
          id: 'agent-2',
          username: 'agent2',
          currentConversations: 1,
          maxConcurrentConversations: 5,
          skills: [
            { id: 'skill-3', name: 'billing', level: SkillLevel.BEGINNER },
          ],
        },
      ];

      mockAgentRepository.find.mockResolvedValue(mockAgents);

      const result = await service.findBestAgentForTask({
        requiredSkills: ['customer_service', 'technical_support'],
      });

      expect(result).toEqual(mockAgents[0]); // agent-1 has matching skills
    });

    it('should return agent with fewest current conversations if no skill requirements', async () => {
      const mockAgents = [
        {
          id: 'agent-2',
          username: 'agent2',
          currentConversations: 0,
          maxConcurrentConversations: 5,
          skills: [],
        },
        {
          id: 'agent-1',
          username: 'agent1',
          currentConversations: 2,
          maxConcurrentConversations: 5,
          skills: [],
        },
      ];

      mockAgentRepository.find.mockResolvedValue(mockAgents);

      const result = await service.findBestAgentForTask({});

      expect(result).toEqual(mockAgents[0]); // agent-2 has 0 current conversations (already sorted)
    });

    it('should return null if no available agents', async () => {
      mockAgentRepository.find.mockResolvedValue([]);

      const result = await service.findBestAgentForTask({});

      expect(result).toBeNull();
    });
  });

  describe('online status management', () => {
    it('should record heartbeat', () => {
      const agentId = 'agent-123';
      const now = Date.now();
      
      service.heartbeat(agentId);
      
      // We can't easily test the internal map, but we can test isOnline
      expect(service.isOnline(agentId, 1000)).toBe(true);
    });

    it('should return online agents within TTL', () => {
      const agentId1 = 'agent-1';
      const agentId2 = 'agent-2';
      
      service.heartbeat(agentId1);
      // Simulate agent-2 heartbeat was 2 minutes ago (outside TTL)
      const onlineMap = (service as any).online;
      onlineMap.set(agentId2, Date.now() - 120000);
      
      const onlineAgents = service.getOnlineAgents(60000);
      
      expect(onlineAgents).toEqual([agentId1]);
    });
  });

  describe('generateReply', () => {
    it('should return empty string for empty input', async () => {
      const result = await service.generateReply({
        conversationId: 'conv-123',
        storeId: 'store-456',
        channel: 'web',
        text: '',
      });

      expect(result).toBe('');
    });

    it('should call logs service', async () => {
      // Mock environment variables for OpenAI config
      process.env.AUTO_AGENT_PROVIDER = 'openai_compatible';
      process.env.AUTO_AGENT_MODEL = 'gpt-3.5-turbo';
      process.env.AUTO_AGENT_BASE_URL = 'https://api.openai.com/v1';
      process.env.AUTO_AGENT_API_KEY = 'test-key';

      const input = {
        conversationId: 'conv-123',
        storeId: 'store-456',
        channel: 'web',
        text: 'Hello, I need help',
      };

      // Mock fetch to return empty response (simulating no reply)
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
      });

      const result = await service.generateReply(input);

      expect(result).toBeTruthy(); // Should return fallback reply
      expect(mockLogsService.logUserUsageStep).toHaveBeenCalled();

      // Clean up
      delete process.env.AUTO_AGENT_PROVIDER;
      delete process.env.AUTO_AGENT_MODEL;
      delete process.env.AUTO_AGENT_BASE_URL;
      delete process.env.AUTO_AGENT_API_KEY;
      (global.fetch as jest.Mock).mockClear();
    });
  });
});