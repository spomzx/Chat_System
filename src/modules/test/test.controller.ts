import {
  Controller,
  Get,
  Query,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { MessageService } from '../message/message.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('test')
@UseGuards(JwtAuthGuard)
export class TestController {
  constructor(private readonly messageService: MessageService) {}

  private assertAdmin(req: any): void {
    const user = req?.user as { isAdmin?: boolean } | undefined;
    if (!user?.isAdmin) {
      throw new ForbiddenException('Admin access required');
    }
  }

  @Get('inbound')
  async createInboundMessage(
    @Req() req: any,
    @Query('conversationId') conversationId: string,
    @Query('text') text: string = '这是一条模拟的接收消息，应该显示在左侧',
    @Query('channel') channel: string = 'TIKTOK_SHOP',
  ) {
    this.assertAdmin(req);
    if (!conversationId) {
      return { ok: false, reason: 'missing conversationId' };
    }

    try {
      const result = await this.messageService.ingestInbound({
        storeId: 'test_store',
        conversationId,
        content: { text },
        channel,
      });
      return result;
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}
