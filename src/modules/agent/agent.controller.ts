import { Controller, Post, Body, Req, UseGuards, BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { ConversationService } from '../conversation/conversation.service';
import { EventsService } from '../events/events.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('agent')
@UseGuards(JwtAuthGuard)
export class AgentController {
  constructor(
    private readonly conv: ConversationService,
    private readonly events: EventsService,
  ) {}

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
    if (result.ok) this.events.emit({ type: 'conversation.locked', conversationId, agentId, ip });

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
    if (result.ok) this.events.emit({ type: 'conversation.released', conversationId, agentId });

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

    const result = await this.conv.touchConversationLock(conversationId, agentId);
    if (result.ok) this.events.emit({ type: 'conversation.heartbeat', conversationId, agentId });

    return { ok: result.ok, conversationId, agentId };
  }
}
