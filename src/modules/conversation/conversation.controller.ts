import { ConversationService } from './conversation.service';
import {
  Controller,
  Get,
  Param,
  Post,
  Body,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller({ path: 'conversation', version: '1' })
@UseGuards(JwtAuthGuard)
export class ConversationController {
  constructor(private readonly conversationService: ConversationService) {}

  @Get('/list')
  list() {
    // 前端用这个
    return this.conversationService.listGrouped();
  }

  @Get('/:id')
  get(@Param('id') id: string) {
    // ✅ 统一走 service
    return this.conversationService.getConversationById(id);
  }

  @Post('/:id/read')
  read(@Param('id') id: string) {
    return this.conversationService.markRead(id);
  }

  @Post('/:id/close')
  close(@Param('id') id: string, @Req() req: any, @Body() body: any) {
    const agentId = String(req?.user?.username || body?.agentId || '').trim();
    if (!agentId) {
      throw new BadRequestException('missing agent identity');
    }
    return this.conversationService.closeConversation(id, agentId);
  }
}
