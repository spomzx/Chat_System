import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateProductCatalogDto,
  CreateProductKnowledgeDto,
  RetrieveKnowledgeDto,
  SearchKnowledgeDto,
  UpdateProductCatalogDto,
  UpdateProductKnowledgeDto,
} from './dto/product-knowledge.dto';
import { ProductKnowledgeService } from './product-knowledge.service';

@Controller({ path: 'product-knowledge', version: '1' })
@UseGuards(JwtAuthGuard)
export class ProductKnowledgeController {
  constructor(private readonly service: ProductKnowledgeService) {}

  @Post('catalogs')
  async createCatalog(@Body() body: CreateProductCatalogDto) {
    return this.service.createCatalog(body);
  }

  @Get('catalogs')
  async listCatalogs(
    @Query('channel') channel?: string,
    @Query('enabled') enabled?: string,
  ) {
    const enabledFlag =
      enabled === undefined
        ? undefined
        : ['1', 'true', 'yes', 'on'].includes(String(enabled).toLowerCase());

    return this.service.listCatalogs({
      channel: String(channel || '').trim() || undefined,
      enabled: enabledFlag,
    });
  }

  @Put('catalogs/:id')
  async updateCatalog(@Param('id') id: string, @Body() body: UpdateProductCatalogDto) {
    return this.service.updateCatalog(id, body);
  }

  @Delete('catalogs/:id')
  async deleteCatalog(@Param('id') id: string) {
    return this.service.deleteCatalog(id);
  }

  @Post()
  async create(@Body() body: CreateProductKnowledgeDto) {
    return this.service.create(body);
  }

  @Get()
  async list(
    @Query('channel') channel?: string,
    @Query('languageCode') languageCode?: string,
    @Query('language') language?: string,
    @Query('catalogId') catalogId?: string,
    @Query('enabled') enabled?: string,
  ) {
    const enabledFlag =
      enabled === undefined
        ? undefined
        : ['1', 'true', 'yes', 'on'].includes(String(enabled).toLowerCase());
    const languageResolved = String(languageCode || language || '').trim();

    return this.service.list({
      channel: String(channel || '').trim() || undefined,
      languageCode: languageResolved || undefined,
      catalogId: String(catalogId || '').trim() || undefined,
      enabled: enabledFlag,
    });
  }

  @Post('search')
  async search(@Body() body: SearchKnowledgeDto) {
    const bodyAny = body as SearchKnowledgeDto & { language?: string };
    return this.service.searchKnowledge({
      channel: String(body.channel || '').trim() || undefined,
      languageCode:
        String(body.languageCode || bodyAny.language || '').trim() || undefined,
      query: String(body.query || '').trim(),
      limit: Number(body.limit || 3),
    });
  }

  @Post('retrieve')
  async retrieve(@Body() body: RetrieveKnowledgeDto) {
    return this.service.retrieve({
      query: String(body.query || '').trim(),
      languageCode: String(body.languageCode || '').trim() || undefined,
      channel: String(body.channel || '').trim() || undefined,
      topK: Number(body.topK || 3),
    });
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() body: UpdateProductKnowledgeDto) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async delete(@Param('id') id: string) {
    return this.service.delete(id);
  }
}
