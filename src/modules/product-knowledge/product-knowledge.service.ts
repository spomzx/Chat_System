import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  IKnowledgeRetriever,
  KnowledgeRetrieverInput,
  KnowledgeRetrieverResult,
} from '../../ai/contracts/knowledge-retriever.contract';
import { ContextMessageRole } from '../conversation-context/interfaces/conversation-context.interface';
import { CreateProductDto } from './dto/create-product.dto';
import { CreateProductKnowledgeDto } from './dto/create-product-knowledge.dto';
import { ProductKnowledgeType } from './enums/product-knowledge-type.enum';
import { ProductCatalog } from './entities/product-catalog.entity';
import { Product } from './entities/product.entity';
import { ProductKnowledgeChunk } from './entities/product-knowledge-chunk.entity';
import { ProductKnowledge } from './entities/product-knowledge.entity';
import {
  ProductKnowledgeSearchItem,
  ProductKnowledgeSearchResult,
} from './interfaces/product-knowledge-result.interface';

export type ProductKnowledgeSnippet = {
  id: string;
  productId: string;
  productName: string;
  sku?: string;
  category?: string;
  languageCode: string;
  knowledgeType: string;
  title: string;
  content: string;
  question: string;
  answer: string;
  tags: string[];
  priority: number;
};

@Injectable()
export class ProductKnowledgeService implements IKnowledgeRetriever {
  private readonly logger = new Logger(ProductKnowledgeService.name);
  private readonly minChunkSize = 200;
  private readonly maxChunkSize = 500;

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(ProductCatalog)
    private readonly catalogRepository: Repository<ProductCatalog>,
    @InjectRepository(ProductKnowledge)
    private readonly knowledgeRepository: Repository<ProductKnowledge>,
    @InjectRepository(ProductKnowledgeChunk)
    private readonly chunkRepository: Repository<ProductKnowledgeChunk>,
  ) {}

  async createProduct(input: CreateProductDto): Promise<Product> {
    const productId = String(input.productId || '').trim();
    const sku = String(input.sku || '').trim();
    const productName = String(input.productName || '').trim();
    if (!productId || !sku || !productName) {
      throw new BadRequestException('productId, sku, productName are required');
    }

    const exists = await this.productRepository.findOne({
      where: [{ productId }, { sku }],
    });
    if (exists) {
      throw new BadRequestException('productId or sku already exists');
    }

    const product = this.productRepository.create({
      productId,
      sku,
      productName,
      category: String(input.category || '').trim() || undefined,
      brand: String(input.brand || '').trim() || undefined,
      status: input.status || 'active',
    });
    const saved = await this.productRepository.save(product);

    // Keep legacy product_catalog in sync for old FK compatibility.
    const existingCatalog = await this.catalogRepository.findOne({ where: { id: saved.id } });
    if (!existingCatalog) {
      await this.catalogRepository.save(
        this.catalogRepository.create({
          id: saved.id,
          name: saved.productName,
          sku: saved.sku,
          category: saved.category,
          brand: saved.brand,
          status: saved.status === 'inactive' ? 'archived' : 'active',
          externalProductId: saved.productId,
          defaultLanguage: 'zh-CN',
          sourceType: 'manual',
          enabled: true,
        }),
      );
    }

    return saved;
  }

  async createKnowledge(input: CreateProductKnowledgeDto): Promise<ProductKnowledge> {
    const product = await this.productRepository.findOne({ where: { id: input.productId } });
    if (!product) {
      throw new NotFoundException(`Product ${input.productId} not found`);
    }

    const knowledge = this.knowledgeRepository.create({
      productId: product.id,
      catalogId: product.id,
      knowledgeType: String(input.knowledgeType || ProductKnowledgeType.DESCRIPTION).trim(),
      title: String(input.title || '').trim(),
      content: String(input.content || '').trim(),
      question: String(input.title || '').trim(),
      answer: String(input.content || '').trim(),
      languageCode: String(input.languageCode || 'zh-CN').trim() || 'zh-CN',
      priority: input.priority ?? 100,
    });

    const saved = await this.knowledgeRepository.save(knowledge);
    await this.buildChunksForKnowledge(saved.id);
    return this.getKnowledgeById(saved.id);
  }

  async getKnowledgeByProduct(productId: string): Promise<{
    product: Product;
    knowledge: ProductKnowledge[];
  }> {
    const product = await this.productRepository.findOne({ where: { id: productId } });
    if (!product) {
      throw new NotFoundException(`Product ${productId} not found`);
    }

    const knowledge = await this.knowledgeRepository.find({
      where: { productId },
      order: { priority: 'ASC', updatedAt: 'DESC' },
    });

    return { product, knowledge };
  }

  async getKnowledgeByProductId(
    productId: string,
    options?: { languageCode?: string; knowledgeType?: string },
  ): Promise<ProductKnowledge[]> {
    const where: Record<string, unknown> = { productId };
    if (options?.languageCode) where.languageCode = options.languageCode;
    if (options?.knowledgeType) where.knowledgeType = options.knowledgeType;
    return this.knowledgeRepository.find({
      where,
      order: { priority: 'ASC', updatedAt: 'DESC' },
    });
  }

  async searchKnowledgeWithResult(input: {
    query: string;
    languageCode?: string;
    conversationContext?: {
      messages?: Array<{ role?: string; content?: string; translatedContent?: string }>;
    };
    limit?: number;
    productId?: string;
  }): Promise<ProductKnowledgeSearchResult> {
    const query = String(input.query || '').trim();
    if (!query) {
      return { matched: false, query: '', items: [] };
    }

    const limit = Math.max(1, Math.min(Number(input.limit || 5), 20));
    const languageCode = String(input.languageCode || 'zh-CN').trim() || 'zh-CN';

    const contextUserText = (input.conversationContext?.messages || [])
      .filter((m) => String(m.role || '').toUpperCase() === ContextMessageRole.USER)
      .slice(-3)
      .map((m) => String(m.translatedContent || m.content || '').trim())
      .filter(Boolean)
      .join(' ')
      .trim();

    const effectiveQuery =
      query.length <= 8 && contextUserText
        ? `${contextUserText} ${query}`.slice(0, 600).trim()
        : query;

    const preferredTypes = this.detectKnowledgeTypes(effectiveQuery);

    const queryBuilder = this.knowledgeRepository
      .createQueryBuilder('knowledge')
      .leftJoinAndSelect('knowledge.product', 'product')
      .where('knowledge.languageCode = :languageCode', { languageCode })
      .andWhere('product.status = :status', { status: 'active' });

    if (input.productId) {
      queryBuilder.andWhere('knowledge.productId = :productId', { productId: input.productId });
    }

    const terms = this.extractTerms(effectiveQuery);

    const candidates = await queryBuilder
      .orderBy('knowledge.priority', 'ASC')
      .addOrderBy('knowledge.updatedAt', 'DESC')
      .take(120)
      .getMany();

    const scored = candidates
      .map((item) => {
        const score = this.scoreKnowledge(item, effectiveQuery, terms, preferredTypes);
        return { item, score };
      })
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const items: ProductKnowledgeSearchItem[] = scored.map(({ item, score }) => ({
      id: item.id,
      productId: item.productId,
      productName: item.product?.productName || '',
      sku: item.product?.sku,
      knowledgeType: item.knowledgeType,
      title: item.title,
      contentSummary: item.content.slice(0, 220),
      score,
      languageCode: item.languageCode,
    }));

    if (items.length > 0) {
      this.logger.log(
        `knowledge search hit: query=${query}, effectiveQuery=${effectiveQuery}, products=${items
          .map((x) => x.productName)
          .join('|')}, types=${items.map((x) => x.knowledgeType).join('|')}, scores=${items
          .map((x) => x.score)
          .join('|')}`,
      );
    } else {
      this.logger.warn(`knowledge search miss: query=${query}, effectiveQuery=${effectiveQuery}`);
    }

    return {
      matched: items.length > 0,
      query: effectiveQuery,
      items,
    };
  }

  async searchKnowledge(input: {
    channel?: string;
    languageCode?: string;
    query: string;
    knowledgeType?: string;
    catalogId?: string;
    limit?: number;
    conversationContext?: {
      messages?: Array<{ role?: string; content?: string; translatedContent?: string }>;
    };
  }): Promise<ProductKnowledgeSnippet[]> {
    const result = await this.searchKnowledgeWithResult({
      query: input.query,
      languageCode: input.languageCode,
      limit: input.limit,
      conversationContext: input.conversationContext,
      productId: input.catalogId,
    });

    return result.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      category: undefined,
      languageCode: item.languageCode,
      knowledgeType: item.knowledgeType,
      title: item.title,
      content: item.contentSummary,
      question: item.title,
      answer: item.contentSummary,
      tags: [item.knowledgeType],
      priority: 100,
    }));
  }

  async retrieve(input: KnowledgeRetrieverInput): Promise<KnowledgeRetrieverResult[]> {
    const snippets = await this.searchKnowledge({
      query: String(input.query || '').trim(),
      languageCode: String(input.languageCode || '').trim() || undefined,
      limit: Math.max(1, Math.min(Number(input.topK || 3), 10)),
    });

    if (!snippets.length) {
      return [];
    }

    const chunks = await this.chunkRepository.find({
      where: { knowledgeId: In(snippets.map((s) => s.id)) },
      order: { chunkIndex: 'ASC' },
    });

    if (!chunks.length) {
      return snippets.map((item, index) => ({
        id: item.id,
        content: item.answer,
        score: 100 - index * 10,
        metadata: {
          knowledgeId: item.id,
          productName: item.productName,
          knowledgeType: item.knowledgeType,
        },
      }));
    }

    const rankMap = new Map(snippets.map((s, index) => [s.id, 100 - index * 10]));
    return chunks.slice(0, Math.max(1, Math.min(Number(input.topK || 3), 10))).map((chunk) => ({
      id: chunk.id,
      content: String(chunk.chunkText || chunk.content || '').trim(),
      score: rankMap.get(chunk.knowledgeId) ?? 1,
      metadata: {
        knowledgeId: chunk.knowledgeId,
        chunkIndex: chunk.chunkIndex,
      },
    }));
  }

  async getKnowledgeContextForMessage(
    query: string,
    languageCode?: string,
    _channel?: string,
  ): Promise<string> {
    const retrieved = await this.retrieve({
      query,
      languageCode,
      topK: 3,
    });

    return retrieved.map((item, i) => `#${i + 1} ${item.content}`).join('\n');
  }

  async buildChunksForKnowledge(knowledgeId: string): Promise<ProductKnowledgeChunk[]> {
    const knowledge = await this.getKnowledgeById(knowledgeId);
    await this.chunkRepository.delete({ knowledgeId });

    const text = String(knowledge.content || '').trim();
    if (!text) {
      this.logger.warn(`chunk build skipped: empty content, knowledgeId=${knowledgeId}`);
      return [];
    }

    const rawChunks = this.splitToChunks(text);

    const entities = rawChunks.map((chunkText, chunkIndex) =>
      this.chunkRepository.create({
        knowledgeId,
        chunkIndex,
        languageCode: knowledge.languageCode,
        chunkText,
        content: chunkText,
        tokenCount: this.countTokens(chunkText),
        embedding: null,
      }),
    );

    const saved = await this.chunkRepository.save(entities);
    this.logger.log(
      `chunk build success: knowledgeId=${knowledgeId}, chunkCount=${saved.length}, sizes=${saved
        .map((x) => String(x.chunkText || x.content || '').length)
        .join('|')}`,
    );

    return saved;
  }

  private async getKnowledgeById(id: string): Promise<ProductKnowledge> {
    const knowledge = await this.knowledgeRepository.findOne({
      where: { id },
      relations: { product: true },
    });
    if (!knowledge) {
      throw new NotFoundException(`Knowledge ${id} not found`);
    }
    return knowledge;
  }

  private splitToChunks(text: string): string[] {
    const normalized = String(text || '').replace(/\s+/g, ' ').trim();
    if (!normalized) return [];

    const chunks: string[] = [];
    let cursor = 0;

    while (cursor < normalized.length) {
      const remaining = normalized.length - cursor;
      if (remaining <= this.maxChunkSize) {
        chunks.push(normalized.slice(cursor));
        break;
      }

      let end = cursor + this.maxChunkSize;
      const preferredSplit = normalized.lastIndexOf('。', end);
      const fallbackSplit = normalized.lastIndexOf(' ', end);

      if (preferredSplit > cursor + this.minChunkSize) {
        end = preferredSplit + 1;
      } else if (fallbackSplit > cursor + this.minChunkSize) {
        end = fallbackSplit;
      }

      chunks.push(normalized.slice(cursor, end).trim());
      cursor = end;
    }

    return chunks.filter(Boolean);
  }

  private countTokens(text: string): number {
    const zh = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const words = text
      .replace(/[\u4e00-\u9fff]/g, ' ')
      .split(/\s+/)
      .filter(Boolean).length;
    return Math.max(1, zh + words);
  }

  private extractTerms(text: string): string[] {
    const ascii = text
      .toLowerCase()
      .split(/[^a-z0-9\u4e00-\u9fff]+/i)
      .map((x) => x.trim())
      .filter((x) => x.length >= 2);

    const cjk = (text.match(/[\u4e00-\u9fff]{2,6}/g) || []).map((x) => x.trim());
    return Array.from(new Set([...ascii, ...cjk]));
  }

  private detectKnowledgeTypes(text: string): Set<string> {
    const q = text.toLowerCase();
    const set = new Set<string>();

    if (/送礼|礼物|纪念日|生日|gift/.test(q)) set.add(ProductKnowledgeType.GIFT_SUGGESTION);
    if (/材质|掉色|褪色|过敏|material/.test(q)) set.add(ProductKnowledgeType.MATERIAL);
    if (/保养|护理|清洁|care/.test(q)) set.add(ProductKnowledgeType.CARE);
    if (/物流|发货|几天到|多久到|shipping|delivery/.test(q)) set.add(ProductKnowledgeType.SHIPPING);
    if (/退货|退款|换货|售后|return/.test(q)) set.add(ProductKnowledgeType.RETURN_POLICY);
    if (/尺寸|手围|size/.test(q)) set.add(ProductKnowledgeType.SIZE);
    if (/介绍|是什么|description/.test(q)) set.add(ProductKnowledgeType.DESCRIPTION);

    return set;
  }

  private scoreKnowledge(
    item: ProductKnowledge,
    fullQuery: string,
    terms: string[],
    preferredTypes: Set<string>,
  ): number {
    const title = String(item.title || '').toLowerCase();
    const content = String(item.content || '').toLowerCase();
    const productName = String(item.product?.productName || '').toLowerCase();
    const sku = String(item.product?.sku || '').toLowerCase();
    const category = String(item.product?.category || '').toLowerCase();
    const query = String(fullQuery || '').toLowerCase();
    const categoryAliases = this.resolveCategoryAliases(category);

    let score = 0;
    let semanticHit = false;

    if (query.includes(productName) && productName) {
      score += 30;
      semanticHit = true;
    }
    if (query.includes(sku) && sku) {
      score += 26;
      semanticHit = true;
    }
    if (query.includes(title) && title.length >= 2) {
      score += 18;
      semanticHit = true;
    }

    for (const term of terms) {
      const needle = term.toLowerCase();
      if (title.includes(needle)) {
        score += 10;
        semanticHit = true;
      }
      if (content.includes(needle)) {
        score += 6;
        semanticHit = true;
      }
      if (productName.includes(needle)) {
        score += 12;
        semanticHit = true;
      }
      if (sku.includes(needle)) {
        score += 10;
        semanticHit = true;
      }
      if (category.includes(needle) || categoryAliases.some((alias) => alias.includes(needle) || needle.includes(alias))) {
        score += 8;
        semanticHit = true;
      }
    }

    if (preferredTypes.has(item.knowledgeType)) {
      score += 14;
      semanticHit = true;
    }
    if (semanticHit) {
      score += Math.max(0, 8 - Math.floor((item.priority || 100) / 50));
    }

    return Number(score.toFixed(2));
  }

  private resolveCategoryAliases(category: string): string[] {
    const normalized = String(category || '').toLowerCase();
    if (!normalized) return [];

    const aliases: string[] = [normalized];
    if (normalized.includes('bracelet')) aliases.push('手链');
    if (normalized.includes('necklace')) aliases.push('项链');
    if (normalized.includes('ring')) aliases.push('戒指');
    if (normalized.includes('earring')) aliases.push('耳环');
    return aliases;
  }
}
