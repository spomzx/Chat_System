import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateProductDto } from './dto/create-product.dto';
import { CreateProductKnowledgeDto } from './dto/create-product-knowledge.dto';
import { SearchProductKnowledgeDto } from './dto/search-product-knowledge.dto';
import { ProductKnowledgeService } from './product-knowledge.service';

@Controller({ path: 'product-knowledge', version: '1' })
@UseGuards(JwtAuthGuard)
export class ProductKnowledgeController {
  constructor(private readonly service: ProductKnowledgeService) {}

  @Post('products')
  async createProduct(@Body() body: CreateProductDto) {
    return this.service.createProduct(body);
  }

  @Post('knowledge')
  async createKnowledge(@Body() body: CreateProductKnowledgeDto) {
    return this.service.createKnowledge(body);
  }

  @Get('search')
  async searchKnowledge(@Query() query: SearchProductKnowledgeDto) {
    return this.service.searchKnowledgeWithResult({
      query: String(query.query || '').trim(),
      languageCode: String(query.languageCode || '').trim() || undefined,
      limit: Number(query.limit || 5),
    });
  }

  @Get('products/:id')
  async getKnowledgeByProduct(@Param('id') id: string) {
    return this.service.getKnowledgeByProduct(id);
  }
}
