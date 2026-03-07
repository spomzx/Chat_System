import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { MessageTemplateService } from './message.template.service';
import type { MessageTemplate } from './message.template.interface';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

@Controller('message/templates')
@UseGuards(JwtAuthGuard)
export class MessageTemplateController {
  constructor(private readonly templateService: MessageTemplateService) {}

  private assertAdmin(req: any): void {
    const user = req?.user as { isAdmin?: boolean } | undefined;
    if (!user?.isAdmin) {
      throw new ForbiddenException('Admin access required');
    }
  }

  @Post()
  createTemplate(@Body() input: {
    name: string;
    content: string;
  }, @Req() req: any): MessageTemplate {
    this.assertAdmin(req);
    return this.templateService.createTemplate(input);
  }

  @Get()
  listTemplates(): MessageTemplate[] {
    return this.templateService.listTemplates();
  }

  @Get(':id')
  getTemplate(@Param('id') id: string): MessageTemplate | undefined {
    return this.templateService.getTemplateById(id);
  }

  @Put(':id')
  updateTemplate(@Param('id') id: string, @Body() input: {
    name?: string;
    content?: string;
    variables?: string[];
  }, @Req() req: any): MessageTemplate | undefined {
    this.assertAdmin(req);
    return this.templateService.updateTemplate(id, input);
  }

  @Delete(':id')
  deleteTemplate(@Param('id') id: string, @Req() req: any): { ok: boolean } {
    this.assertAdmin(req);
    const success = this.templateService.deleteTemplate(id);
    return { ok: success };
  }

  @Post(':id/render')
  renderTemplate(@Param('id') id: string, @Body() variables: Record<string, any>): { rendered: string } {
    const rendered = this.templateService.renderTemplate(id, variables);
    return { rendered };
  }
}