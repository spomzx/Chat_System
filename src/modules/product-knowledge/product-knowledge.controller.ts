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
  RetrieveQueryDto,
  SearchKnowledgeDto,
  SearchQueryDto,
  UpdateProductCatalogDto,
  UpdateProductKnowledgeDto,
} from './dto/product-knowledge.dto';
import { ProductKnowledgeService } from './product-knowledge.service';

@Controller({ path: 'product-knowledge', version: '1' })
@UseGuards(JwtAuthGuard)
export class ProductKnowledgeController {
  constructor(private readonly service: ProductKnowledgeService) {}

  // ── Catalog endpoints ────────────────────────────────────────────────────

  @Post('catalog')
  async createCatalogV2(@Body() body: CreateProductCatalogDto) {
    return this.service.createCatalog(body);
  }

  @Get('catalog')
  async listCatalogsV2(
    @Query('channel') channel?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('enabled') enabled?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const enabledFlag =
      enabled === undefined ? undefined : ['1', 'true', 'yes', 'on'].includes(String(enabled).toLowerCase());
    return this.service.listCatalogs({
      channel: String(channel || '').trim() || undefined,
      status: String(status || '').trim() || undefined,
      q: String(q || '').trim() || undefined,
      enabled: enabledFlag,
      page: Number(page || 1),
      limit: Number(limit || 20),
    });
  }

  /** MUST come before /:id routes in class — NestJS preserves declaration order */
  @Get('catalog/:id')
  async getCatalogV2(@Param('id') id: string) {
    return this.service.getCatalogById(id);
  }

  @Put('catalog/:id')
  async updateCatalogV2(@Param('id') id: string, @Body() body: UpdateProductCatalogDto) {
    return this.service.updateCatalog(id, body);
  }

  @Delete('catalog/:id')
  async deleteCatalogV2(@Param('id') id: string) {
    return this.service.deleteCatalog(id);
  }

  // v1.3 backward-compat aliases (plural 'catalogs')
  @Post('catalogs')
  async createCatalog(@Body() body: CreateProductCatalogDto) {
    return this.service.createCatalog(body);
  }

  @Get('catalogs')
  async listCatalogs(
    @Query('channel') channel?: string,
    @Query('enabled') enabled?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const enabledFlag =
      enabled === undefined ? undefined : ['1', 'true', 'yes', 'on'].includes(String(enabled).toLowerCase());
    return this.service.listCatalogs({
      channel: String(channel || '').trim() || undefined,
      enabled: enabledFlag,
      page: Number(page || 1),
      limit: Number(limit || 20),
    });
  }

  @Get('catalogs/:id')
  async getCatalog(@Param('id') id: string) {
    return this.service.getCatalogById(id);
  }

  @Put('catalogs/:id')
  async updateCatalog(@Param('id') id: string, @Body() body: UpdateProductCatalogDto) {
    return this.service.updateCatalog(id, body);
  }

  @Delete('catalogs/:id')
  async deleteCatalog(@Param('id') id: string) {
    return this.service.deleteCatalog(id);
  }

  // ── STATIC knowledge routes — MUST appear before /:id ───────────────────

  /**
   * GET /search — query-param search (v1.4 convenience).
   * IMPORTANT: Declared before /:id to prevent NestJS routing conflict.
   */
  @Get('search')
  async searchGet(@Query() query: SearchQueryDto) {
    return this.service.searchKnowledge({
      channel: String(query.channel || '').trim() || undefined,
      languageCode: String(query.languageCode || (query as SearchQueryDto & { language?: string }).language || '').trim() || undefined,
      query: String(query.query || '').trim(),
      knowledgeType: String(query.knowledgeType || '').trim() || undefined,
      catalogId: String(query.catalogId || '').trim() || undefined,
      limit: Number(query.limit || 5),
    });
  }

  /** POST /search — body search (v1.3 compat) */
  @Post('search')
  async search(@Body() body: SearchKnowledgeDto) {
    const bodyAny = body as SearchKnowledgeDto & { language?: string };
    return this.service.searchKnowledge({
      channel: String(body.channel || '').trim() || undefined,
      languageCode: String(body.languageCode || bodyAny.language || '').trim() || undefined,
      query: String(body.query || '').trim(),
      knowledgeType: String(body.knowledgeType || '').trim() || undefined,
      catalogId: String(body.catalogId || '').trim() || undefined,
      limit: Number(body.limit || 5),
    });
  }

  /**
   * GET /retrieve — query-param retrieve (v1.4).
   * IMPORTANT: Declared before /:id.
   */
  @Get('retrieve')
  async retrieveGet(@Query() query: RetrieveQueryDto) {
    return this.service.retrieve({
      query: String(query.query || '').trim(),
      languageCode: String(query.languageCode || '').trim() || undefined,
      channel: String(query.channel || '').trim() || undefined,
      topK: Number(query.topK || 3),
    });
  }

  /** POST /retrieve — body retrieve (v1.3 compat) */
  @Post('retrieve')
  async retrieve(@Body() body: RetrieveKnowledgeDto) {
    return this.service.retrieve({
      query: String(body.query || '').trim(),
      languageCode: String(body.languageCode || '').trim() || undefined,
      channel: String(body.channel || '').trim() || undefined,
      topK: Number(body.topK || 3),
    });
  }

  // ── Parameterized knowledge routes — come AFTER all statics ─────────────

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
    @Query('knowledgeType') knowledgeType?: string,
    @Query('isActive') isActive?: string,
    @Query('enabled') enabled?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const enabledFlag =
      enabled === undefined ? undefined : ['1', 'true', 'yes', 'on'].includes(String(enabled).toLowerCase());
    const isActiveFlag =
      isActive === undefined ? undefined : ['1', 'true', 'yes', 'on'].includes(String(isActive).toLowerCase());
    const languageResolved = String(languageCode || language || '').trim();

    return this.service.list({
      channel: String(channel || '').trim() || undefined,
      languageCode: languageResolved || undefined,
      catalogId: String(catalogId || '').trim() || undefined,
      knowledgeType: String(knowledgeType || '').trim() || undefined,
      isActive: isActiveFlag,
      enabled: enabledFlag,
      page: Number(page || 1),
      limit: Number(limit || 20),
    });
  }

  /** GET /:id — MUST be declared after all static sub-routes */
  @Get(':id')
  async getById(@Param('id') id: string) {
    return this.service.getById(id);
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
