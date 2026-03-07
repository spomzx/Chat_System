import { Body, Controller, Delete, ForbiddenException, Get, Param, ParseIntPipe, Post, Put, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AutoReplyService } from './auto-reply.service';

@Controller('auto-reply')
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
  async list() {
    return this.autoReplyService.findAll();
  }

  @Post()
  async create(
    @Request() req: any,
    @Body() body: { keyword: string; matchPattern: string; replyText: string; priority?: number; groupName?: string; sites?: string[]; enabled?: boolean },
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
    @Body() body: Partial<{ keyword: string; matchPattern: string; replyText: string; enabled: boolean; priority?: number; groupName?: string; sites?: string[] }>,
  ) {
    this.assertAdmin(req);
    return this.autoReplyService.update(id, body);
  }

  @Delete(':id')
  async delete(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    this.assertAdmin(req);
    return this.autoReplyService.delete(id);
  }

  @Post('test')
  async testMatch(@Body() body: { text: string; id?: number }) {
    return this.autoReplyService.testMatch(body);
  }
}
