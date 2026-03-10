import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, FindOptionsWhere } from 'typeorm';
import { TranslationService } from '../translation/translation.service';
import { LogsService } from '../logs/logs.service';
import { DebugService } from '../../common/debug/debug.service';
import { Agent } from './entities/agent.entity';
import { AgentSkill } from './entities/agent-skill.entity';
import { AgentAssignment } from './entities/agent-assignment.entity';
import { AgentPerformance } from './entities/agent-performance.entity';
import { AgentStatus, AgentRole, AgentType } from './entities/agent.entity';
import { SkillLevel } from './entities/agent-skill.entity';
import { AssignmentStatus, AssignmentType } from './entities/agent-assignment.entity';
import { PerformancePeriod } from './entities/agent-performance.entity';

@Injectable()
export class AgentService {
  // 简单在线表：agentId -> lastSeenMs
  private readonly online = new Map<string, number>();

  constructor(
    private readonly translationService: TranslationService,
    private readonly logsService: LogsService,
    private readonly debugService: DebugService,
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<Agent>,
    @InjectRepository(AgentSkill)
    private readonly agentSkillRepository: Repository<AgentSkill>,
    @InjectRepository(AgentAssignment)
    private readonly agentAssignmentRepository: Repository<AgentAssignment>,
    @InjectRepository(AgentPerformance)
    private readonly agentPerformanceRepository: Repository<AgentPerformance>,
  ) {}

  // ==================== 基础在线状态管理 ====================
  heartbeat(agentId: string) {
    this.online.set(agentId, Date.now());
  }

  isOnline(agentId: string, ttlMs = 60_000) {
    const t = this.online.get(agentId);
    return !!t && Date.now() - t <= ttlMs;
  }

  getOnlineAgents(ttlMs = 60_000) {
    const now = Date.now();
    return [...this.online.entries()]
      .filter(([, t]) => now - t <= ttlMs)
      .map(([id]) => id);
  }

  isAutoAgentEnabled(): boolean {
    return ['1', 'true', 'yes', 'on'].includes(
      String(process.env.AUTO_AGENT_ENABLED || 'false')
        .trim()
        .toLowerCase(),
    );
  }

  // ==================== Agent CRUD 操作 ====================
  async createAgent(data: {
    username: string;
    email: string;
    displayName?: string;
    role?: AgentRole;
    type?: AgentType;
    maxConcurrentConversations?: number;
    skills?: string[];
    metadata?: Record<string, any>;
  }): Promise<Agent> {
    const agent = this.agentRepository.create({
      username: data.username,
      email: data.email,
      displayName: data.displayName || data.username,
      role: data.role || AgentRole.AGENT,
      type: data.type || AgentType.HUMAN,
      status: AgentStatus.OFFLINE,
      maxConcurrentConversations: data.maxConcurrentConversations || 5,
      metadata: data.metadata || {},
    });

    const savedAgent = await this.agentRepository.save(agent);

    // 创建技能记录
    if (data.skills && data.skills.length > 0) {
      const skills = data.skills.map(skillName =>
        this.agentSkillRepository.create({
          name: skillName,
          level: SkillLevel.INTERMEDIATE,
          category: 'general',
        })
      );
      await this.agentSkillRepository.save(skills);
    }

    return savedAgent;
  }

  async getAgent(id: string): Promise<Agent> {
    const agent = await this.agentRepository.findOne({
      where: { id },
      relations: ['skills', 'assignments', 'performances'],
    });

    if (!agent) {
      throw new NotFoundException(`Agent with ID ${id} not found`);
    }

    return agent;
  }

  async updateAgent(id: string, data: Partial<Agent>): Promise<Agent> {
    const agent = await this.getAgent(id);
    
    // 更新字段
    Object.assign(agent, data);
    
    return await this.agentRepository.save(agent);
  }

  async deleteAgent(id: string): Promise<void> {
    const agent = await this.getAgent(id);
    await this.agentRepository.remove(agent);
  }

  async listAgents(filters?: {
    status?: AgentStatus;
    role?: AgentRole;
    type?: AgentType;
    skill?: string;
    isActive?: boolean;
    skip?: number;
    take?: number;
  }): Promise<{ agents: Agent[]; total: number }> {
    const where: FindOptionsWhere<Agent> = {};
    
    if (filters?.status) where.status = filters.status;
    if (filters?.role) where.role = filters.role;
    if (filters?.type) where.type = filters.type;
    if (filters?.isActive !== undefined) where.isActive = filters.isActive;

    const [agents, total] = await this.agentRepository.findAndCount({
      where,
      relations: ['skills'],
      skip: filters?.skip || 0,
      take: filters?.take || 20,
      order: { createdAt: 'DESC' },
    });

    // 如果指定了技能筛选
    if (filters?.skill) {
      const filteredAgents = agents.filter(agent =>
        agent.skills?.some(skill => 
          skill.name.toLowerCase().includes(filters.skill!.toLowerCase())
        )
      );
      return { agents: filteredAgents, total: filteredAgents.length };
    }

    return { agents, total };
  }

  // ==================== Agent 状态管理 ====================
  async setAgentStatus(id: string, status: AgentStatus): Promise<Agent> {
    const agent = await this.getAgent(id);
    
    // 如果设置为在线，更新心跳时间
    if (status === AgentStatus.ONLINE) {
      this.heartbeat(id);
      agent.lastSeenAt = new Date();
    }
    
    agent.status = status;
    agent.lastActiveAt = new Date();
    
    return await this.agentRepository.save(agent);
  }

  async getAvailableAgents(): Promise<Agent[]> {
    return await this.agentRepository.find({
      where: {
        status: AgentStatus.ONLINE,
        isActive: true,
      },
      relations: ['skills'],
      order: { currentConversations: 'ASC' }, // 优先分配任务少的客服
    });
  }

  // ==================== 技能管理 ====================
  async addSkillToAgent(agentId: string, skillData: {
    name: string;
    level?: SkillLevel;
    category?: string;
    description?: string;
  }): Promise<AgentSkill> {
    const agent = await this.getAgent(agentId);
    
    const skill = this.agentSkillRepository.create({
      name: skillData.name,
      level: skillData.level || SkillLevel.BEGINNER,
      category: skillData.category || 'general',
      description: skillData.description,
    });
    
    skill.agents = [agent];
    return await this.agentSkillRepository.save(skill);
  }

  async updateAgentSkill(skillId: string, data: Partial<AgentSkill>): Promise<AgentSkill> {
    const skill = await this.agentSkillRepository.findOne({
      where: { id: skillId },
      relations: ['agents'],
    });

    if (!skill) {
      throw new NotFoundException(`Skill with ID ${skillId} not found`);
    }

    Object.assign(skill, data);
    return await this.agentSkillRepository.save(skill);
  }

  async removeSkillFromAgent(skillId: string): Promise<void> {
    const skill = await this.agentSkillRepository.findOne({
      where: { id: skillId },
    });

    if (!skill) {
      throw new NotFoundException(`Skill with ID ${skillId} not found`);
    }

    await this.agentSkillRepository.remove(skill);
  }

  // ==================== 任务分配管理 ====================
  async assignTask(data: {
    agentId: string;
    conversationId: string;
    type?: AssignmentType;
    priority?: number;
    metadata?: Record<string, any>;
  }): Promise<AgentAssignment> {
    const agent = await this.getAgent(data.agentId);
    
    // 检查客服是否达到最大并发任务数
    if (agent.currentConversations >= agent.maxConcurrentConversations) {
      throw new BadRequestException(
        `Agent ${agent.displayName} has reached maximum concurrent conversations (${agent.maxConcurrentConversations})`
      );
    }

    const assignment = this.agentAssignmentRepository.create({
      agentId: data.agentId,
      conversationId: data.conversationId,
      type: data.type || AssignmentType.CONVERSATION,
      status: AssignmentStatus.PENDING,
      priority: data.priority || 1,
      metadata: data.metadata || {},
      assignedAt: new Date(),
    });

    // 更新客服当前任务数
    agent.currentConversations += 1;
    await this.agentRepository.save(agent);

    return await this.agentAssignmentRepository.save(assignment);
  }

  async updateAssignmentStatus(
    assignmentId: string,
    status: AssignmentStatus,
    completedAt?: Date,
  ): Promise<AgentAssignment> {
    const assignment = await this.agentAssignmentRepository.findOne({
      where: { id: assignmentId },
    });

    if (!assignment) {
      throw new NotFoundException(`Assignment with ID ${assignmentId} not found`);
    }

    assignment.status = status;
    if (completedAt) assignment.completedAt = completedAt;
    
    // 如果任务完成，更新客服当前任务数
    if (status === AssignmentStatus.COMPLETED || status === AssignmentStatus.CANCELLED || status === AssignmentStatus.REJECTED) {
      const agent = await this.agentRepository.findOne({
        where: { id: assignment.agentId },
      });
      if (agent && agent.currentConversations > 0) {
        agent.currentConversations -= 1;
        await this.agentRepository.save(agent);
      }
    }

    return await this.agentAssignmentRepository.save(assignment);
  }

  async getAgentAssignments(
    agentId: string,
    filters?: {
      status?: AssignmentStatus;
      type?: AssignmentType;
      startDate?: Date;
      endDate?: Date;
    }
  ): Promise<AgentAssignment[]> {
    const where: FindOptionsWhere<AgentAssignment> = { agentId };
    
    if (filters?.status) where.status = filters.status;
    if (filters?.type) where.type = filters.type;
    if (filters?.startDate || filters?.endDate) {
      where.assignedAt = Between(
        filters.startDate || new Date(0),
        filters.endDate || new Date()
      );
    }

    return await this.agentAssignmentRepository.find({
      where,
      order: { assignedAt: 'DESC' },
    });
  }

  // ==================== 绩效管理 ====================
  async updateAgentPerformance(
    agentId: string,
    data: {
      period: PerformancePeriod;
      totalConversations?: number;
      completedConversations?: number;
      avgResponseTimeMs?: number;
      satisfactionScore?: number;
      metadata?: Record<string, any>;
    }
  ): Promise<AgentPerformance> {
    const agent = await this.getAgent(agentId);
    
    // 查找或创建绩效记录
    let performance = await this.agentPerformanceRepository.findOne({
      where: {
        agentId,
        period: data.period,
        periodStart: this.getPeriodStart(data.period),
      },
    });

    if (!performance) {
      performance = this.agentPerformanceRepository.create({
        agentId,
        period: data.period,
        periodStart: this.getPeriodStart(data.period),
        periodEnd: this.getPeriodEnd(data.period),
      });
    }

    // 更新绩效数据
    if (data.totalConversations !== undefined) performance.totalConversations = data.totalConversations;
    if (data.completedConversations !== undefined) performance.completedConversations = data.completedConversations;
    if (data.avgResponseTimeMs !== undefined) performance.avgResponseTimeMs = data.avgResponseTimeMs;
    if (data.satisfactionScore !== undefined) performance.satisfactionScore = data.satisfactionScore;
    if (data.metadata) performance.metadata = { ...performance.metadata, ...data.metadata };

    // 计算解决率
    if (data.totalConversations && data.completedConversations) {
      performance.resolutionRate = (data.completedConversations / data.totalConversations) * 100;
    }

    return await this.agentPerformanceRepository.save(performance);
  }

  async getAgentPerformance(
    agentId: string,
    period?: PerformancePeriod,
    limit = 10
  ): Promise<AgentPerformance[]> {
    const where: FindOptionsWhere<AgentPerformance> = { agentId };
    
    if (period) where.period = period;

    return await this.agentPerformanceRepository.find({
      where,
      order: { periodStart: 'DESC' },
      take: limit,
    });
  }

  private getPeriodStart(period: PerformancePeriod): Date {
    const now = new Date();
    
    switch (period) {
      case PerformancePeriod.HOURLY:
        return new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours());
      case PerformancePeriod.DAILY:
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
      case PerformancePeriod.WEEKLY:
        const day = now.getDay();
        const diff = now.getDate() - day + (day === 0 ? -6 : 1); // 周一开始
        return new Date(now.getFullYear(), now.getMonth(), diff);
      case PerformancePeriod.MONTHLY:
        return new Date(now.getFullYear(), now.getMonth(), 1);
      case PerformancePeriod.YEARLY:
        return new Date(now.getFullYear(), 0, 1);
      default:
        return now;
    }
  }

  private getPeriodEnd(period: PerformancePeriod): Date {
    const start = this.getPeriodStart(period);
    
    switch (period) {
      case PerformancePeriod.HOURLY:
        return new Date(start.getFullYear(), start.getMonth(), start.getDate(), start.getHours() + 1);
      case PerformancePeriod.DAILY:
        return new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
      case PerformancePeriod.WEEKLY:
        return new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
      case PerformancePeriod.MONTHLY:
        return new Date(start.getFullYear(), start.getMonth() + 1, 1);
      case PerformancePeriod.YEARLY:
        return new Date(start.getFullYear() + 1, 0, 1);
      default:
        return new Date(start.getTime() + 24 * 60 * 60 * 1000); // 默认1天
    }
  }

  // ==================== 智能任务分配 ====================
  async findBestAgentForTask(requirements: {
    requiredSkills?: string[];
    priority?: number;
    type?: AssignmentType;
  }): Promise<Agent | null> {
    const availableAgents = await this.getAvailableAgents();
    
    if (availableAgents.length === 0) {
      return null;
    }

    // 如果没有技能要求，返回任务最少的客服
    if (!requirements.requiredSkills || requirements.requiredSkills.length === 0) {
      return availableAgents[0]; // 已经按currentConversations排序
    }

    // 根据技能匹配度选择最佳客服
    let bestAgent: Agent | null = null;
    let bestScore = -1;

    for (const agent of availableAgents) {
      let score = 0;
      
      // 基础分：任务越少分数越高
      score += (agent.maxConcurrentConversations - agent.currentConversations) * 10;
      
      // 技能匹配分
      if (agent.skills && requirements.requiredSkills) {
        const agentSkillNames = agent.skills.map(skill => skill.name.toLowerCase());
        const matchedSkills = requirements.requiredSkills.filter(skill =>
          agentSkillNames.includes(skill.toLowerCase())
        );
        score += matchedSkills.length * 20;
      }
      
      if (score > bestScore) {
        bestScore = score;
        bestAgent = agent;
      }
    }

    return bestScore > 0 ? bestAgent : availableAgents[0];
  }

  // ==================== 原有的AI回复生成功能 ====================
  async generateReply(input: {
    conversationId: string;
    storeId: string;
    channel: string;
    text: string;
  }): Promise<string> {
    const text = String(input.text || '').trim();
    if (!text) return '';

    const cfg = this.getRuntimeConfig();
    const detectedLanguage = this.detectInputLanguage(text);

    await this.logsService.logUserUsageStep({
      actorType: 'AGENT',
      action: 'AGENT_REPLY',
      step: 'START',
      conversationId: input.conversationId,
      flowId: input.conversationId,
      message: '智能体开始生成回复',
      detail: {
        provider: cfg.provider,
        detectedLanguage,
        channel: input.channel,
      },
    });

    if (cfg.provider === 'openai_compatible') {
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'OPENAI_ATTEMPT',
        conversationId: input.conversationId,
        flowId: input.conversationId,
        detail: { model: cfg.model || null, baseUrl: cfg.baseUrl || null },
      });
      const modelReply = await this.tryOpenAiCompatibleReply(
        input,
        cfg,
        detectedLanguage,
      );
      if (modelReply) {
        await this.logsService.logUserUsageStep({
          actorType: 'AGENT',
          action: 'AGENT_REPLY',
          step: 'OPENAI_SUCCESS',
          conversationId: input.conversationId,
          flowId: input.conversationId,
          detail: { textPreview: modelReply.slice(0, 120) },
        });
        if (!cfg.forceReplyLanguage) return modelReply;
        return this.enforceReplyLanguage(modelReply, detectedLanguage);
      }
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'OPENAI_EMPTY',
        conversationId: input.conversationId,
        flowId: input.conversationId,
      });
    }

    if (cfg.provider === 'webhook' || cfg.provider === 'openai_compatible') {
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'WEBHOOK_ATTEMPT',
        conversationId: input.conversationId,
        flowId: input.conversationId,
        detail: { webhookUrl: cfg.webhookUrl || null },
      });
      const webhookReply = await this.tryWebhookReply(input, cfg);
      if (webhookReply) {
        await this.logsService.logUserUsageStep({
          actorType: 'AGENT',
          action: 'AGENT_REPLY',
          step: 'WEBHOOK_SUCCESS',
          conversationId: input.conversationId,
          flowId: input.conversationId,
          detail: { textPreview: webhookReply.slice(0, 120) },
        });
        if (!cfg.forceReplyLanguage) return webhookReply;
        return this.enforceReplyLanguage(webhookReply, detectedLanguage);
      }
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'WEBHOOK_EMPTY',
        conversationId: input.conversationId,
        flowId: input.conversationId,
      });
    }

    const fallback = this.fallbackReply(cfg, detectedLanguage);
    await this.logsService.logUserUsageStep({
      actorType: 'AGENT',
      action: 'AGENT_REPLY',
      step: 'FALLBACK',
      conversationId: input.conversationId,
      flowId: input.conversationId,
      detail: { textPreview: fallback.slice(0, 120) },
    });
    if (!cfg.forceReplyLanguage) return fallback;
    return this.enforceReplyLanguage(fallback, detectedLanguage);
  }

  private getRuntimeConfig() {
    const providerRaw = String(
      process.env.AUTO_AGENT_PROVIDER || 'openai_compatible',
    )
      .trim()
      .toLowerCase();

    const provider =
      providerRaw === 'webhook' ? 'webhook' : 'openai_compatible';

    return {
      provider,
      model: String(process.env.AUTO_AGENT_MODEL || '').trim(),
      webhookUrl: String(process.env.AUTO_AGENT_WEBHOOK_URL || '').trim(),
      timeoutMs: Math.max(
        1000,
        Number(process.env.AUTO_AGENT_TIMEOUT_MS || 8000),
      ),
      baseUrl: String(
        process.env.AUTO_AGENT_BASE_URL || 'https://api.openai.com/v1',
      ).trim(),
      apiKey: String(process.env.AUTO_AGENT_API_KEY || '').trim(),
      temperature: Number(process.env.AUTO_AGENT_TEMPERATURE || 0.3),
      maxTokens: Math.max(32, Number(process.env.AUTO_AGENT_MAX_TOKENS || 512)),
      forceReplyLanguage: ['1', 'true', 'yes', 'on'].includes(
        String(process.env.AUTO_AGENT_FORCE_REPLY_LANGUAGE || 'true')
          .trim()
          .toLowerCase(),
      ),
      systemPrompt: String(
        process.env.AUTO_AGENT_SYSTEM_PROMPT ||
          '你是电商客服智能体。请简洁、礼貌、可执行地回复用户。',
      ).trim(),
      fallbackText: String(process.env.AUTO_AGENT_FALLBACK_TEXT || '').trim(),
    };
  }

  private async tryWebhookReply(
    input: {
      conversationId: string;
      storeId: string;
      channel: string;
      text: string;
    },
    cfg: { webhookUrl: string; timeoutMs: number },
  ): Promise<string> {
    const endpoint = cfg.webhookUrl;
    if (!endpoint) return '';

    this.debugService.log({
      stage: 'ai invocation',
      conversationId: input.conversationId,
      messageId: null,
      input: {
        provider: 'webhook',
        webhookUrl: endpoint,
      },
      decision: { channel: input.channel },
      output: null,
    });

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: input.conversationId,
          storeId: input.storeId,
          channel: input.channel,
          text: input.text,
        }),
        signal: ctrl.signal,
      });

      clearTimeout(timer);

      if (!response.ok) return '';
      const data: any = await response.json();

      const candidate =
        data?.reply ?? data?.replyText ?? data?.text ?? data?.message ?? '';

      const reply = String(candidate || '').trim();
      if (reply) {
        this.debugService.log({
          stage: 'ai response',
          conversationId: input.conversationId,
          messageId: null,
          input: { provider: 'webhook' },
          decision: { ok: true },
          output: { text: reply },
        });
      }

      return reply;
    } catch {
      return '';
    }
  }

  private async tryOpenAiCompatibleReply(
    input: {
      conversationId: string;
      storeId: string;
      channel: string;
      text: string;
    },
    cfg: {
      model: string;
      baseUrl: string;
      apiKey: string;
      timeoutMs: number;
      systemPrompt: string;
      temperature: number;
      maxTokens: number;
    },
    detectedLanguage: string,
  ): Promise<string> {
    if (!cfg.model || !cfg.baseUrl || !cfg.apiKey) {
      return '';
    }

    this.debugService.log({
      stage: 'ai invocation',
      conversationId: input.conversationId,
      messageId: null,
      input: {
        provider: 'openai_compatible',
        model: cfg.model,
        baseUrl: cfg.baseUrl,
        language: detectedLanguage,
      },
      decision: { channel: input.channel },
      output: null,
    });

    const url = `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          messages: [
            { role: 'system', content: cfg.systemPrompt },
            { role: 'user', content: input.text },
          ],
          temperature: cfg.temperature,
          max_tokens: cfg.maxTokens,
        }),
        signal: ctrl.signal,
      });

      clearTimeout(timer);

      if (!response.ok) return '';
      const data: any = await response.json();

      const candidate = data?.choices?.[0]?.message?.content ?? '';
      const reply = String(candidate || '').trim();
      if (reply) {
        this.debugService.log({
          stage: 'ai response',
          conversationId: input.conversationId,
          messageId: null,
          input: { provider: 'openai_compatible' },
          decision: { ok: true },
          output: { text: reply },
        });
      }

      return reply;
    } catch {
      return '';
    }
  }

  private fallbackReply(
    cfg: { fallbackText: string },
    detectedLanguage: string,
  ): string {
    if (cfg.fallbackText) {
      return cfg.fallbackText;
    }

    const templates: Record<string, string> = {
      'zh-CN':
        '您好，已收到您的消息。我是智能客服助手，请提供订单号、商品名和具体诉求，我会尽快为您处理。',
      'en-US':
        'Hello, we received your message. I am your support assistant. Please share your order number, product name, and request, and I will handle it as soon as possible.',
      'th-TH':
        'สวัสดี เราได้รับข้อความของคุณแล้ว ฉันคือผู้ช่วยบริการลูกค้า กรุณาแจ้งหมายเลขคำสั่งซื้อ ชื่อสินค้า และรายละเอียดปัญหา แล้วฉันจะรีบดำเนินการให้',
      'vi-VN':
        'Xin chào, chúng tôi đã nhận được tin nhắn của bạn. Tôi là trợ lý chăm sóc khách hàng. Vui lòng cung cấp mã đơn hàng, tên sản phẩm và yêu cầu cụ thể, tôi sẽ xử lý sớm nhất.',
      'ms-MY':
        'Hai, kami telah menerima mesej anda. Saya pembantu khidmat pelanggan. Sila berikan nombor pesanan, nama produk dan permintaan anda, saya akan bantu secepat mungkin.',
      'id-ID':
        'Halo, kami sudah menerima pesan Anda. Saya asisten layanan pelanggan. Mohon kirim nomor pesanan, nama produk, dan kebutuhan Anda, saya akan segera membantu.',
      'tl-PH':
        'Hello, natanggap na namin ang mensahe mo. Ako ang customer support assistant. Pakibigay ang order number, pangalan ng produkto, at ang concern mo para maasikaso ko agad.',
    };

    return templates[detectedLanguage] || templates['en-US'];
  }

  private async enforceReplyLanguage(
    replyText: string,
    detectedLanguage: string,
  ): Promise<string> {
    const text = String(replyText || '').trim();
    if (!text) return '';

    const replyLanguage = this.detectInputLanguage(text);
    if (replyLanguage === detectedLanguage) {
      return text;
    }

    try {
      const translated = await this.translationService.translate(
        text,
        detectedLanguage,
        replyLanguage,
      );
      const normalized = String(translated || '').trim();
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'LANGUAGE_ENFORCED',
        message: '智能体回复语种已强制对齐',
        detail: {
          from: replyLanguage,
          to: detectedLanguage,
          translated: Boolean(normalized),
        },
      });
      return normalized || text;
    } catch {
      await this.logsService.logUserUsageStep({
        actorType: 'AGENT',
        action: 'AGENT_REPLY',
        step: 'LANGUAGE_ENFORCE_FAILED',
        message: '智能体回复语种对齐失败，保留原文',
        detail: {
          from: replyLanguage,
          to: detectedLanguage,
        },
      });
      return text;
    }
  }

  private detectInputLanguage(text: string): string {
    const raw = String(text || '').trim();
    if (!raw) return 'en-US';
    const lower = raw.toLowerCase();

    if (/[^\x00-\x7F]/.test(raw)) {
      if (/[\u4e00-\u9fff]/.test(raw)) return 'zh-CN';
      if (/[\u0e00-\u0e7f]/.test(raw)) return 'th-TH';
      if (/[ăâđêôơưĂÂĐÊÔƠƯ]/.test(raw)) return 'vi-VN';
      if (/[\u1000-\u109f]/.test(raw)) return 'my-MM';
      if (/[\u1780-\u17ff]/.test(raw)) return 'km-KH';
      if (/[\u0e80-\u0eff]/.test(raw)) return 'lo-LA';
    }

    if (/(\bkumusta\b|\bsalamat\b|\bpo\b|\bopo\b)/.test(lower)) return 'tl-PH';
    if (/(\bapa\b|\bboleh\b|\bterima kasih\b|\bpesanan\b)/.test(lower))
      return 'ms-MY';
    if (/(\bharga\b|\bpesanan\b|\bkirim\b|\bproduk\b)/.test(lower))
      return 'id-ID';
    if (/(\bxin chao\b|\bcam on\b|\bdon hang\b)/.test(lower)) return 'vi-VN';

    return 'en-US';
  }

  private languageLabel(code: string): string {
    const labels: Record<string, string> = {
      'zh-CN': '简体中文',
      'en-US': 'English',
      'th-TH': 'ไทย',
      'vi-VN': 'Tiếng Việt',
      'ms-MY': 'Bahasa Melayu',
      'id-ID': 'Bahasa Indonesia',
      'tl-PH': 'Filipino',
      'my-MM': 'မြန်မာဘာသာ',
      'km-KH': 'ខ្មែរ',
      'lo-LA': 'ລາວ',
    };
    return labels[code] || code;
  }
}
