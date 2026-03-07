import { BadRequestException, Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { MessageService } from './message.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('message')
@UseGuards(JwtAuthGuard)
export class MessageController {
  constructor(private readonly messageService: MessageService) {}

  // 发送 OUT（前端点 Send 调这个）
  @Post('/:conversationId/send')
  async send(@Param('conversationId') conversationId: string, @Body() body: any) {
    if (!String(body?.text || '').trim()) {
      throw new BadRequestException('text is required');
    }
    console.log('收到发送消息请求:', { conversationId, body });
    const result = await this.messageService.sendOutbound({
      conversationId,
      storeId: String(body?.storeId || '').trim(),
      text: String(body?.text || '').trim(),
      channel: body?.channel,
    });
    console.log('发送消息结果:', result);
    return result;
  }

  // 使用模板发送消息
  @Post('/:conversationId/send/template')
  sendWithTemplate(@Param('conversationId') conversationId: string, @Body() body: any) {
    if (!String(body?.templateId || '').trim()) {
      throw new BadRequestException('templateId is required');
    }
    return this.messageService.sendOutboundWithTemplate({
      conversationId,
      templateId: String(body?.templateId || '').trim(),
      variables: body?.variables || {},
      storeId: String(body?.storeId || '').trim(),
      channel: body?.channel,
    });
  }

  // 人工重试（失败后点 Retry 调这个）
  @Post('/:conversationId/:messageId/retry')
  retry(@Param('conversationId') conversationId: string, @Param('messageId') messageId: string) {
    return this.messageService.retryOutbound({
      conversationId,
      messageId,
    });
  }
}
