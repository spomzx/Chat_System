import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AutoReplyService } from './auto-reply.service';

@Controller({ path: 'auto-reply', version: VERSION_NEUTRAL })
@UseGuards(JwtAuthGuard)
export class AutoReplyController {
  constructor(private readonly autoReplyService: AutoReplyService) {}

  private assertAdmin(req: any): void {
    const isAdmin = Boolean(req?.user?.isAdmin);
    if (!isAdmin) {
      throw new ForbiddenException('Admin access required');
    }
  }

  @Get()
  async list(
    @Query('channel') channel?: string,
    @Query('language') language?: string,
    @Query('enabled') enabled?: string,
  ) {
    const enabledFlag =
      enabled === undefined
        ? undefined
        : ['1', 'true', 'yes', 'on'].includes(String(enabled).toLowerCase());
    return this.autoReplyService.findAll({
      channel: channel ? String(channel).trim() : undefined,
      language: language ? String(language).trim() : undefined,
      enabled: enabledFlag,
    });
  }

  @Post()
  async create(
    @Request() req: any,
    @Body()
    body: {
      keyword: string;
      matchPattern: string;
      replyText?: string;
      channel?: string;
      language?: string;
      intent?: string;
      actionType?: 'template' | 'ai' | 'handoff';
      templateId?: string;
      priority?: number;
      groupName?: string;
      sites?: string[];
      enabled?: boolean;
    },
  ) {
    this.assertAdmin(req);
    return this.autoReplyService.create(body);
  }

  @Get(':id')
  async getById(@Param('id', ParseIntPipe) id: number) {
    return this.autoReplyService.findById(id);
  }

  @Put(':id')
  async update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: Partial<{
      keyword: string;
      matchPattern: string;
      replyText: string;
      channel: string;
      language: string;
      intent: string;
      actionType: 'template' | 'ai' | 'handoff';
      templateId: string;
      enabled: boolean;
      priority?: number;
      groupName?: string;
      sites?: string[];
    }>,
  ) {
    this.assertAdmin(req);
    return this.autoReplyService.update(id, body);
  }

  @Delete(':id')
  async delete(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    this.assertAdmin(req);
    return this.autoReplyService.delete(id);
  }

  @Post('test')
  async testMatch(@Body() body: { text: string; id?: number }) {
    return this.autoReplyService.testMatch(body);
  }
}
