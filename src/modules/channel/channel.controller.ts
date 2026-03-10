import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChannelService } from './channel.service';

@Controller('channel')
@UseGuards(JwtAuthGuard)
export class ChannelController {
  constructor(private readonly channelService: ChannelService) {}

  @Get()
  async list() {
    return this.channelService.list();
  }

  @Post()
  async create(
    @Body()
    body: {
      channelType?: string;
      storeName?: string;
      storeCode?: string;
    },
  ) {
    const channelType = String(body?.channelType || '').trim();
    const storeName = String(body?.storeName || '').trim();
    const storeCode = String(body?.storeCode || '').trim();

    if (!channelType || !storeName || !storeCode) {
      throw new BadRequestException('channelType/storeName/storeCode 不能为空');
    }

    return this.channelService.create({ channelType, storeName, storeCode });
  }

  @Put(':id/toggle')
  async toggle(@Param('id', ParseIntPipe) id: number) {
    const updated = await this.channelService.toggle(id);
    if (!updated) {
      throw new BadRequestException('渠道绑定不存在');
    }
    return updated;
  }

  @Delete(':id')
  async delete(@Param('id', ParseIntPipe) id: number) {
    const ok = await this.channelService.delete(id);
    return { ok };
  }
}
