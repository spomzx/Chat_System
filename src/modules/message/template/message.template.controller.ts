import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { MessageTemplateService } from './message.template.service';
import type { MessageTemplate } from './message.template.interface';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

@Controller()
@UseGuards(JwtAuthGuard)
export class MessageTemplateController {
  constructor(private readonly templateService: MessageTemplateService) {}

  private assertAdmin(req: any): void {
    const user = req?.user as { isAdmin?: boolean } | undefined;
    if (!user?.isAdmin) {
      throw new ForbiddenException('Admin access required');
    }
  }

  @Post('templates')
  @Post('message/templates')
  async createTemplate(
    @Body()
    input: {
      name: string;
      channel?: string;
      language?: string;
      content: string;
      enabled?: boolean;
    },
    @Req() req: any,
  ): Promise<MessageTemplate> {
    this.assertAdmin(req);
    return this.templateService.createTemplate(input);
  }

  @Get('templates')
  @Get('message/templates')
  async listTemplates(
    @Query('channel') channel?: string,
    @Query('language') language?: string,
    @Query('enabled') enabled?: string,
  ): Promise<MessageTemplate[]> {
    const enabledFlag =
      enabled === undefined
        ? undefined
        : ['1', 'true', 'yes', 'on'].includes(String(enabled).toLowerCase());
    return this.templateService.listTemplates({
      channel: channel ? String(channel).trim() : undefined,
      language: language ? String(language).trim() : undefined,
      enabled: enabledFlag,
    });
  }

  @Get('templates/:id')
  @Get('message/templates/:id')
  async getTemplate(@Param('id') id: string): Promise<MessageTemplate | undefined> {
    return this.templateService.getTemplateById(id);
  }

  @Put('templates/:id')
  @Put('message/templates/:id')
  async updateTemplate(
    @Param('id') id: string,
    @Body()
    input: {
      name?: string;
      channel?: string;
      language?: string;
      content?: string;
      enabled?: boolean;
      variables?: string[];
    },
    @Req() req: any,
  ): Promise<MessageTemplate | undefined> {
    this.assertAdmin(req);
    return this.templateService.updateTemplate(id, input);
  }

  @Delete('templates/:id')
  @Delete('message/templates/:id')
  async deleteTemplate(
    @Param('id') id: string,
    @Req() req: any,
  ): Promise<{ ok: boolean }> {
    this.assertAdmin(req);
    const success = await this.templateService.deleteTemplate(id);
    return { ok: success };
  }

  @Post('templates/:id/render')
  @Post('message/templates/:id/render')
  async renderTemplate(
    @Param('id') id: string,
    @Body() variables: Record<string, any>,
  ): Promise<{ rendered: string }> {
    const rendered = await this.templateService.renderTemplate(id, variables);
    return { rendered };
  }
}
