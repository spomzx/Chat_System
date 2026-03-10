import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ConversationService } from '../conversation/conversation.service';
import { EventsService } from '../events/events.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgentService } from './agent.service';
import { AgentStatus, AgentRole, AgentType } from './entities/agent.entity';
import { SkillLevel } from './entities/agent-skill.entity';
import { AssignmentStatus, AssignmentType } from './entities/agent-assignment.entity';
import { PerformancePeriod } from './entities/agent-performance.entity';

@Controller('agent')
@UseGuards(JwtAuthGuard)
export class AgentController {
  constructor(
    private readonly conv: ConversationService,
    private readonly events: EventsService,
    private readonly agentService: AgentService,
  ) {}

  // ==================== 原有的对话管理API ====================
  @Post('claim')
  async claim(@Req() req: Request, @Body() body: any) {
    const authUser = (req as any)?.user?.username;
    const agentId = String(authUser || body?.agentId || '').trim();
    const conversationId = String(body?.conversationId || '').trim();
    if (!agentId || !conversationId) {
      throw new BadRequestException('missing agentId/conversationId');
    }

    // 可选：记录来源 IP
    const ip =
      (req.headers['x-forwarded-for'] as string) ||
      req.socket?.remoteAddress ||
      '';

    const result = await this.conv.claimConversation(conversationId, agentId);
    if (result.ok)
      this.events.emit({
        type: 'conversation.locked',
        conversationId,
        agentId,
        ip,
      });

    return { ok: result.ok, conversationId, agentId };
  }

  @Post('release')
  async release(@Req() req: Request, @Body() body: any) {
    const authUser = (req as any)?.user?.username;
    const agentId = String(authUser || body?.agentId || '').trim();
    const conversationId = String(body?.conversationId || '').trim();
    if (!agentId || !conversationId) {
      throw new BadRequestException('missing agentId/conversationId');
    }

    const result = await this.conv.releaseConversation(conversationId, agentId);
    if (result.ok)
      this.events.emit({
        type: 'conversation.released',
        conversationId,
        agentId,
      });

    return { ok: result.ok, conversationId, agentId };
  }

  @Post('heartbeat')
  async heartbeat(@Req() req: Request, @Body() body: any) {
    const authUser = (req as any)?.user?.username;
    const agentId = String(authUser || body?.agentId || '').trim();
    const conversationId = String(body?.conversationId || '').trim();
    if (!agentId || !conversationId) {
      throw new BadRequestException('missing agentId/conversationId');
    }

    const result = await this.conv.touchConversationLock(
      conversationId,
      agentId,
    );
    if (result.ok)
      this.events.emit({
        type: 'conversation.heartbeat',
        conversationId,
        agentId,
      });

    return { ok: result.ok, conversationId, agentId };
  }

  // ==================== 新的Agent管理API ====================
  @Post()
  async createAgent(@Body() body: {
    username: string;
    email: string;
    displayName?: string;
    role?: AgentRole;
    type?: AgentType;
    maxConcurrentConversations?: number;
    skills?: string[];
    metadata?: Record<string, any>;
  }) {
    return await this.agentService.createAgent(body);
  }

  @Get()
  async listAgents(
    @Query('status') status?: AgentStatus,
    @Query('role') role?: AgentRole,
    @Query('type') type?: AgentType,
    @Query('skill') skill?: string,
    @Query('isActive') isActive?: string,
    @Query('skip') skip?: string,
    @Query('take') take?: string,
  ) {
    const filters = {
      status: status as AgentStatus,
      role: role as AgentRole,
      type: type as AgentType,
      skill,
      isActive: isActive ? isActive === 'true' : undefined,
      skip: skip ? parseInt(skip, 10) : undefined,
      take: take ? parseInt(take, 10) : undefined,
    };
    return await this.agentService.listAgents(filters);
  }

  @Get(':id')
  async getAgent(@Param('id') id: string) {
    return await this.agentService.getAgent(id);
  }

  @Put(':id')
  async updateAgent(
    @Param('id') id: string,
    @Body() body: Partial<{
      displayName: string;
      email: string;
      role: AgentRole;
      type: AgentType;
      maxConcurrentConversations: number;
      isActive: boolean;
      metadata: Record<string, any>;
    }>,
  ) {
    return await this.agentService.updateAgent(id, body);
  }

  @Delete(':id')
  async deleteAgent(@Param('id') id: string) {
    await this.agentService.deleteAgent(id);
    return { success: true, message: `Agent ${id} deleted successfully` };
  }

  // ==================== Agent状态管理API ====================
  @Post(':id/status')
  async setAgentStatus(
    @Param('id') id: string,
    @Body() body: { status: AgentStatus },
  ) {
    return await this.agentService.setAgentStatus(id, body.status);
  }

  @Get('available/list')
  async getAvailableAgents() {
    return await this.agentService.getAvailableAgents();
  }

  // ==================== 技能管理API ====================
  @Post(':id/skills')
  async addSkillToAgent(
    @Param('id') id: string,
    @Body() body: {
      name: string;
      level?: SkillLevel;
      category?: string;
      description?: string;
    },
  ) {
    return await this.agentService.addSkillToAgent(id, body);
  }

  @Put('skills/:skillId')
  async updateAgentSkill(
    @Param('skillId') skillId: string,
    @Body() body: Partial<{
      name: string;
      level: SkillLevel;
      category: string;
      description: string;
      isActive: boolean;
    }>,
  ) {
    return await this.agentService.updateAgentSkill(skillId, body);
  }

  @Delete('skills/:skillId')
  async removeSkillFromAgent(@Param('skillId') skillId: string) {
    await this.agentService.removeSkillFromAgent(skillId);
    return { success: true, message: `Skill ${skillId} removed successfully` };
  }

  // ==================== 任务分配管理API ====================
  @Post('assign')
  async assignTask(@Body() body: {
    agentId: string;
    conversationId: string;
    type?: AssignmentType;
    priority?: number;
    metadata?: Record<string, any>;
  }) {
    return await this.agentService.assignTask(body);
  }

  @Put('assignments/:assignmentId/status')
  async updateAssignmentStatus(
    @Param('assignmentId') assignmentId: string,
    @Body() body: { status: AssignmentStatus; completedAt?: Date },
  ) {
    return await this.agentService.updateAssignmentStatus(
      assignmentId,
      body.status,
      body.completedAt,
    );
  }

  @Get(':id/assignments')
  async getAgentAssignments(
    @Param('id') id: string,
    @Query('status') status?: AssignmentStatus,
    @Query('type') type?: AssignmentType,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const filters = {
      status: status as AssignmentStatus,
      type: type as AssignmentType,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    };
    return await this.agentService.getAgentAssignments(id, filters);
  }

  // ==================== 绩效管理API ====================
  @Post(':id/performance')
  async updateAgentPerformance(
    @Param('id') id: string,
    @Body() body: {
      period: PerformancePeriod;
      totalConversations?: number;
      completedConversations?: number;
      avgResponseTimeMs?: number;
      satisfactionScore?: number;
      metadata?: Record<string, any>;
    },
  ) {
    return await this.agentService.updateAgentPerformance(id, body);
  }

  @Get(':id/performance')
  async getAgentPerformance(
    @Param('id') id: string,
    @Query('period') period?: PerformancePeriod,
    @Query('limit') limit?: string,
  ) {
    return await this.agentService.getAgentPerformance(
      id,
      period,
      limit ? parseInt(limit, 10) : 10,
    );
  }

  // ==================== 智能任务分配API ====================
  @Post('find-best')
  async findBestAgentForTask(@Body() body: {
    requiredSkills?: string[];
    priority?: number;
    type?: AssignmentType;
  }) {
    const agent = await this.agentService.findBestAgentForTask(body);
    if (!agent) {
      throw new NotFoundException('No available agent found for the task');
    }
    return agent;
  }

  // ==================== AI回复生成API ====================
  @Post('generate-reply')
  async generateReply(@Body() body: {
    conversationId: string;
    storeId: string;
    channel: string;
    text: string;
  }) {
    return await this.agentService.generateReply(body);
  }

  // ==================== 在线状态API ====================
  @Get('online/list')
  async getOnlineAgents(@Query('ttlMs') ttlMs?: string) {
    const ttl = ttlMs ? parseInt(ttlMs, 10) : 60000;
    return this.agentService.getOnlineAgents(ttl);
  }

  @Get(':id/online')
  async isAgentOnline(
    @Param('id') id: string,
    @Query('ttlMs') ttlMs?: string,
  ) {
    const ttl = ttlMs ? parseInt(ttlMs, 10) : 60000;
    return { online: this.agentService.isOnline(id, ttl) };
  }

  @Post(':id/online/heartbeat')
  async agentHeartbeat(@Param('id') id: string) {
    this.agentService.heartbeat(id);
    return { success: true, message: `Heartbeat recorded for agent ${id}` };
  }
}
