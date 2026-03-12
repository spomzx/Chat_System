import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  IKnowledgeRetriever,
  KnowledgeRetrieverInput,
  KnowledgeRetrieverResult,
} from '../../ai/contracts/knowledge-retriever.contract';
import {
  CreateProductCatalogDto,
  CreateProductKnowledgeDto,
  UpdateProductCatalogDto,
  UpdateProductKnowledgeDto,
} from './dto/product-knowledge.dto';
import { ProductCatalog } from './entities/product-catalog.entity';
import { ProductKnowledgeChunk } from './entities/product-knowledge-chunk.entity';
import { ProductKnowledge } from './entities/product-knowledge.entity';
import {
  KnowledgeType,
  CatalogStatus,
  CatalogSourceType,
  SupportedKnowledgeLanguage,
  KnowledgeSearchOptions,
  KnowledgeRetrieveOptions,
} from './interfaces/product-knowledge.interfaces';

export type ProductKnowledgeSnippet = {
  id: string;
  catalogId: string;
  productName: string;
  sku?: string;
  category?: string;
  languageCode: string;
  knowledgeType: string;
  title: string;
  content: string;
  /** v1.3 compat aliases */
  question: string;
  answer: string;
  tags: string[];
  priority: number;
};

export type PaginatedResult<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};

@Injectable()
export class ProductKnowledgeService implements IKnowledgeRetriever {
  private readonly chunkSize = 400;
  private readonly minMergeLength = 80;

  constructor(
    @InjectRepository(ProductCatalog)
    private readonly catalogRepository: Repository<ProductCatalog>,
    @InjectRepository(ProductKnowledge)
    private readonly knowledgeRepository: Repository<ProductKnowledge>,
    @InjectRepository(ProductKnowledgeChunk)
    private readonly chunkRepository: Repository<ProductKnowledgeChunk>,
  ) {}

  // ──────────────────────────────────────────────────────────────────────────
  // Catalog CRUD
  // ──────────────────────────────────────────────────────────────────────────

  async createCatalog(input: CreateProductCatalogDto): Promise<ProductCatalog> {
    const displayName = String(input.productName || input.name || '').trim();
    if (!displayName) {
      throw new BadRequestException('productName (or name) is required');
    }
    const catalog = this.catalogRepository.create({
      name: displayName,
      channel: String(input.channel || '').trim() || undefined,
      sku: String(input.sku || '').trim() || undefined,
      category: String(input.category || '').trim() || undefined,
      enabled: input.enabled === undefined ? true : Boolean(input.enabled),
      externalProductId: String(input.externalProductId || '').trim() || undefined,
      channelAccountId: String(input.channelAccountId || '').trim() || undefined,
      slug: String(input.slug || '').trim() || undefined,
      brand: String(input.brand || '').trim() || undefined,
      status: (input.status as CatalogStatus) || 'active',
      defaultLanguage: String(input.defaultLanguage || 'zh-CN').trim(),
      sourceType: (input.sourceType as CatalogSourceType) || 'manual',
    });
    return this.catalogRepository.save(catalog);
  }

  async getCatalogById(id: string): Promise<ProductCatalog> {
    const item = await this.catalogRepository.findOne({ where: { id } });
    if (!item) throw new NotFoundException(`Product catalog ${id} not found`);
    return item;
  }

  async listCatalogs(filters?: {
    channel?: string;
    enabled?: boolean;
    status?: string;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<ProductCatalog>> {
    const page = Math.max(1, Number(filters?.page || 1));
    const limit = Math.max(1, Math.min(Number(filters?.limit || 20), 100));

    const query = this.catalogRepository.createQueryBuilder('catalog');

    if (filters?.channel) {
      query.andWhere('catalog.channel = :channel', { channel: filters.channel });
    }
    if (typeof filters?.enabled === 'boolean') {
      query.andWhere('catalog.enabled = :enabled', { enabled: filters.enabled });
    }
    if (filters?.status) {
      query.andWhere('catalog.status = :status', { status: filters.status });
    }
    if (filters?.q) {
      query.andWhere(
        '(catalog.name LIKE :q OR catalog.sku LIKE :q OR catalog.brand LIKE :q)',
        { q: `%${filters.q}%` },
      );
    }

    query.orderBy('catalog.updatedAt', 'DESC').skip((page - 1) * limit).take(limit);

    const [items, total] = await query.getManyAndCount();
    return { items, total, page, limit };
  }

  async updateCatalog(id: string, patch: UpdateProductCatalogDto): Promise<ProductCatalog> {
    const item = await this.catalogRepository.findOne({ where: { id } });
    if (!item) throw new NotFoundException(`Product catalog ${id} not found`);

    const displayName = String(patch.productName || patch.name || '').trim();
    if (displayName) item.name = displayName;
    if (patch.channel !== undefined) item.channel = String(patch.channel || '').trim() || undefined;
    if (patch.sku !== undefined) item.sku = String(patch.sku || '').trim() || undefined;
    if (patch.category !== undefined) item.category = String(patch.category || '').trim() || undefined;
    if (patch.enabled !== undefined) item.enabled = Boolean(patch.enabled);
    if (patch.externalProductId !== undefined) item.externalProductId = patch.externalProductId || undefined;
    if (patch.channelAccountId !== undefined) item.channelAccountId = patch.channelAccountId || undefined;
    if (patch.slug !== undefined) item.slug = patch.slug || undefined;
    if (patch.brand !== undefined) item.brand = patch.brand || undefined;
    if (patch.status !== undefined) item.status = patch.status as CatalogStatus;
    if (patch.defaultLanguage !== undefined) item.defaultLanguage = patch.defaultLanguage;
    if (patch.sourceType !== undefined) item.sourceType = patch.sourceType as CatalogSourceType;

    return this.catalogRepository.save(item);
  }

  async deleteCatalog(id: string): Promise<{ ok: boolean }> {
    const result = await this.catalogRepository.delete({ id });
    return { ok: Boolean(result.affected && result.affected > 0) };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Knowledge CRUD
  // ──────────────────────────────────────────────────────────────────────────

  async create(input: CreateProductKnowledgeDto): Promise<ProductKnowledge> {
    const catalogId = await this.resolveCatalogId(input);
    const languageCode = this.resolveLanguageCode(input.languageCode, input.language);

    const title = String(input.title || input.question || '').trim();
    const content = String(input.content || input.answer || '').trim();
    const plainTextContent = this.stripForPlainText(content || title);

    const entity = this.knowledgeRepository.create({
      catalogId,
      languageCode,
      knowledgeType: (input.knowledgeType as KnowledgeType) || 'description',
      title: title || undefined,
      content: content || undefined,
      plainTextContent: plainTextContent || undefined,
      // v1.3 backward compat mirrors
      question: title || String(input.question || '').trim(),
      answer: content || String(input.answer || '').trim(),
      tags: this.normalizeTags(input.tags),
      enabled: input.enabled === undefined ? true : Boolean(input.enabled),
      isActive: input.isActive === undefined ? true : Boolean(input.isActive),
      priority: input.priority !== undefined ? Number(input.priority) : 100,
      sourceType: String(input.sourceType || 'manual').trim(),
    });
    const saved = await this.knowledgeRepository.save(entity);
    await this.rebuildChunks(saved.id);
    return this.findKnowledgeById(saved.id);
  }

  async getById(id: string): Promise<ProductKnowledge> {
    return this.findKnowledgeById(id);
  }

  async list(filters?: {
    channel?: string;
    languageCode?: string;
    enabled?: boolean;
    isActive?: boolean;
    knowledgeType?: string;
    catalogId?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<ProductKnowledge>> {
    const page = Math.max(1, Number(filters?.page || 1));
    const limit = Math.max(1, Math.min(Number(filters?.limit || 20), 100));

    const query = this.knowledgeRepository
      .createQueryBuilder('knowledge')
      .leftJoinAndSelect('knowledge.catalog', 'catalog')
      .orderBy('knowledge.priority', 'ASC')
      .addOrderBy('knowledge.updatedAt', 'DESC');

    if (filters?.catalogId) {
      query.andWhere('knowledge.catalogId = :catalogId', { catalogId: filters.catalogId });
    }
    if (filters?.channel) {
      query.andWhere('catalog.channel = :channel', { channel: filters.channel });
    }
    if (filters?.languageCode) {
      query.andWhere('knowledge.languageCode = :languageCode', { languageCode: filters.languageCode });
    }
    if (typeof filters?.enabled === 'boolean') {
      query.andWhere('knowledge.enabled = :enabled', { enabled: filters.enabled });
    }
    if (typeof filters?.isActive === 'boolean') {
      query.andWhere('knowledge.isActive = :isActive', { isActive: filters.isActive });
    }
    if (filters?.knowledgeType) {
      query.andWhere('knowledge.knowledgeType = :knowledgeType', { knowledgeType: filters.knowledgeType });
    }

    query.skip((page - 1) * limit).take(limit);
    const [items, total] = await query.getManyAndCount();
    return { items, total, page, limit };
  }

  /**
   * Get all knowledge for a specific product (by catalogId).
   * Returns all languages and types, sorted by priority then updatedAt.
   */
  async getKnowledgeByProductId(
    catalogId: string,
    options?: { languageCode?: string; knowledgeType?: string },
  ): Promise<ProductKnowledge[]> {
    const query = this.knowledgeRepository
      .createQueryBuilder('knowledge')
      .leftJoinAndSelect('knowledge.catalog', 'catalog')
      .where('knowledge.catalogId = :catalogId', { catalogId })
      .andWhere('knowledge.isActive = :isActive', { isActive: true })
      .orderBy('knowledge.priority', 'ASC')
      .addOrderBy('knowledge.knowledgeType', 'ASC');

    if (options?.languageCode) {
      query.andWhere('knowledge.languageCode = :languageCode', { languageCode: options.languageCode });
    }
    if (options?.knowledgeType) {
      query.andWhere('knowledge.knowledgeType = :knowledgeType', { knowledgeType: options.knowledgeType });
    }
    return query.getMany();
  }

  async update(id: string, patch: UpdateProductKnowledgeDto): Promise<ProductKnowledge> {
    const item = await this.knowledgeRepository.findOne({ where: { id } });
    if (!item) throw new NotFoundException(`Product knowledge ${id} not found`);

    let needsChunkRebuild = false;

    if (patch.catalogId !== undefined) {
      await this.ensureCatalogExists(patch.catalogId);
      item.catalogId = patch.catalogId;
    }
    const newLanguage = patch.languageCode || patch.language;
    if (newLanguage !== undefined) {
      item.languageCode = newLanguage as SupportedKnowledgeLanguage;
      needsChunkRebuild = true;
    }
    if (patch.knowledgeType !== undefined) {
      item.knowledgeType = patch.knowledgeType as KnowledgeType;
    }

    // Handle title/content with v1.3 compat mirroring
    const newTitle = patch.title !== undefined ? patch.title : patch.question;
    const newContent = patch.content !== undefined ? patch.content : patch.answer;

    if (newTitle !== undefined) {
      const titleStr = String(newTitle || '').trim();
      item.title = titleStr || undefined;
      item.question = titleStr;
      needsChunkRebuild = true;
    }
    if (newContent !== undefined) {
      const contentStr = String(newContent || '').trim();
      item.content = contentStr || undefined;
      item.answer = contentStr;
      item.plainTextContent = this.stripForPlainText(contentStr) || undefined;
      needsChunkRebuild = true;
    }
    if (patch.tags !== undefined) item.tags = this.normalizeTags(patch.tags);
    if (patch.enabled !== undefined) item.enabled = Boolean(patch.enabled);
    if (patch.isActive !== undefined) item.isActive = Boolean(patch.isActive);
    if (patch.priority !== undefined) item.priority = Number(patch.priority);
    if (patch.sourceType !== undefined) item.sourceType = String(patch.sourceType || 'manual');

    await this.knowledgeRepository.save(item);
    if (needsChunkRebuild) await this.rebuildChunks(item.id);
    return this.findKnowledgeById(item.id);
  }

  async delete(id: string): Promise<{ ok: boolean }> {
    const result = await this.knowledgeRepository.delete({ id });
    return { ok: Boolean(result.affected && result.affected > 0) };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Search & Retrieve (v1.4)
  // ──────────────────────────────────────────────────────────────────────────

  async searchKnowledge(input: {
    channel?: string;
    languageCode?: string;
    query: string;
    knowledgeType?: string;
    catalogId?: string;
    limit?: number;
  }): Promise<ProductKnowledgeSnippet[]> {
    const queryText = String(input.query || '').trim();
    if (!queryText) return [];

    const { items } = await this.list({
      channel: input.channel,
      languageCode: input.languageCode,
      isActive: true,
      knowledgeType: input.knowledgeType,
      catalogId: input.catalogId,
      limit: 200,
    });

    const terms = this.extractTerms(queryText);
    const scored = items
      .map((item) => ({ item, score: this.scoreItem(item, queryText, terms) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.item.priority - b.item.priority)
      .slice(0, Math.max(1, Math.min(Number(input.limit || 5), 20)));

    return scored.map(({ item }) => this.toSnippet(item));
  }

  /**
   * v1.4 search with KnowledgeSearchOptions, returns metadata-enriched results.
   */
  async searchProductKnowledge(
    query: string,
    options?: KnowledgeSearchOptions,
  ): Promise<ProductKnowledgeSnippet[]> {
    return this.searchKnowledge({
      query,
      channel: options?.channel,
      languageCode: options?.languageCode,
      knowledgeType: options?.knowledgeType,
      catalogId: options?.catalogId,
      limit: options?.limit,
    });
  }

  /** AI contract: backward-compatible retrieve with chunk content */
  async retrieve(input: KnowledgeRetrieverInput): Promise<KnowledgeRetrieverResult[]> {
    const queryText = String(input.query || '').trim();
    if (!queryText) return [];

    const entries = await this.searchKnowledge({
      query: queryText,
      channel: String(input.channel || '').trim() || undefined,
      languageCode: String(input.languageCode || '').trim() || undefined,
      limit: Math.max(1, Math.min(Number(input.topK || 3), 10)),
    });
    if (!entries.length) return [];

    const chunks = await this.chunkRepository.find({
      where: { knowledgeId: In(entries.map((e) => e.id)) },
      order: { chunkIndex: 'ASC' },
    });

    const scoreMap = new Map(entries.map((e, i) => [e.id, 100 - i * 10]));
    return chunks
      .map((chunk) => ({
        id: chunk.id,
        content: chunk.content,
        score: scoreMap.get(chunk.knowledgeId) ?? 1,
        metadata: {
          knowledgeId: chunk.knowledgeId,
          chunkIndex: chunk.chunkIndex,
          languageCode: chunk.languageCode,
        },
      }))
      .slice(0, Math.max(1, Math.min(Number(input.topK || 3), 10)));
  }

  /**
   * v1.4 retrieve: returns enriched chunk results with catalog and knowledge metadata.
   */
  async retrieveRelevantKnowledge(
    query: string,
    options?: KnowledgeRetrieveOptions,
  ): Promise<KnowledgeRetrieverResult[]> {
    return this.retrieve({
      query,
      channel: options?.channel,
      languageCode: options?.languageCode,
      topK: options?.topK,
    });
  }

  async getKnowledgeContextForMessage(
    query: string,
    languageCode?: string,
    channel?: string,
  ): Promise<string> {
    const retrieved = await this.retrieve({ query, languageCode, channel, topK: 3 });
    if (!retrieved.length) return '';
    return retrieved.map((item, i) => `#${i + 1} ${item.content}`).join('\n');
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Internal helpers
  // ──────────────────────────────────────────────────────────────────────────

  private toSnippet(item: ProductKnowledge): ProductKnowledgeSnippet {
    const displayTitle = item.title || item.question || '';
    const displayContent = item.content || item.answer || '';
    return {
      id: item.id,
      catalogId: item.catalogId,
      productName: item.catalog?.name || 'Unknown Product',
      sku: item.catalog?.sku,
      category: item.catalog?.category,
      languageCode: item.languageCode,
      knowledgeType: item.knowledgeType || 'description',
      title: displayTitle,
      content: displayContent,
      question: displayTitle,
      answer: displayContent,
      tags: Array.isArray(item.tags) ? item.tags : [],
      priority: item.priority ?? 100,
    };
  }

  private extractTerms(text: string): string[] {
    const lower = text.toLowerCase();
    const asciiTerms = lower
      .split(/[^a-z0-9\u4e00-\u9fff]+/i)
      .map((x) => x.trim())
      .filter((x) => x.length >= 2);
    const cjkTerms = (text.match(/[\u4e00-\u9fff]{2,4}/g) || []).map((x) => x.trim());
    return Array.from(new Set([...asciiTerms, ...cjkTerms]));
  }

  private scoreItem(item: ProductKnowledge, fullQuery: string, terms: string[]): number {
    const haystack = [
      item.catalog?.name,
      item.catalog?.sku,
      item.catalog?.category,
      item.title,
      item.content,
      item.plainTextContent,
      item.question,
      item.answer,
      ...(Array.isArray(item.tags) ? item.tags : []),
    ]
      .map((x) => String(x || '').toLowerCase())
      .join(' \n ');

    let score = 0;
    const q = fullQuery.toLowerCase();
    if (haystack.includes(q)) score += 8;

    for (const term of terms) {
      if (!term) continue;
      const hitCount = haystack.split(term.toLowerCase()).length - 1;
      score += hitCount * 2;
      // Title/productName hits get a bonus
      const titleHay = [item.title, item.catalog?.name].map((x) => String(x || '').toLowerCase()).join(' ');
      if (titleHay.includes(term.toLowerCase())) score += 3;
    }

    if (item.catalog?.name && q.includes(String(item.catalog.name).toLowerCase())) score += 4;
    if (item.catalog?.sku && q.includes(String(item.catalog.sku).toLowerCase())) score += 4;

    return score;
  }

  private extractKeywords(text: string): string[] {
    const terms = this.extractTerms(text);
    const freq = new Map<string, number>();
    for (const t of terms) freq.set(t, (freq.get(t) || 0) + 1);
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([term]) => term);
  }

  /** Strip markdown syntax and HTML tags, collapse whitespace. */
  private stripForPlainText(text: string): string {
    return String(text || '')
      .replace(/<[^>]+>/g, ' ')      // HTML tags
      .replace(/```[\s\S]*?```/g, ' ') // fenced code blocks
      .replace(/`[^`]+`/g, ' ')       // inline code
      .replace(/!\[.*?\]\(.*?\)/g, ' ') // images
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // links → keep text
      .replace(/#{1,6}\s/g, ' ')       // headings
      .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, '$1') // bold/italic
      .replace(/>[^\n]+/g, ' ')        // blockquotes
      .replace(/[-*+]\s/g, ' ')        // list bullets
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  private async findKnowledgeById(id: string): Promise<ProductKnowledge> {
    const item = await this.knowledgeRepository.findOne({
      where: { id },
      relations: { catalog: true },
    });
    if (!item) throw new NotFoundException(`Product knowledge ${id} not found`);
    return item;
  }

  private normalizeTags(input?: string[]): string[] {
    if (!Array.isArray(input)) return [];
    return Array.from(new Set(input.map((x) => String(x || '').trim()).filter(Boolean)));
  }

  private resolveLanguageCode(languageCode?: string, fallback?: string): SupportedKnowledgeLanguage {
    const value = String(languageCode || fallback || '').trim();
    if (!value) throw new BadRequestException('languageCode is required');
    return value as SupportedKnowledgeLanguage;
  }

  private async resolveCatalogId(input: CreateProductKnowledgeDto): Promise<string> {
    if (input.catalogId) {
      await this.ensureCatalogExists(input.catalogId);
      return input.catalogId;
    }

    const name = String(input.productName || '').trim();
    if (!name) throw new BadRequestException('catalogId or productName is required');

    const channel = String(input.channel || '').trim() || undefined;
    const sku = String(input.sku || '').trim() || undefined;
    const category = String(input.category || '').trim() || undefined;

    let catalog = await this.catalogRepository.findOne({ where: { name, channel, sku } });
    if (!catalog) {
      catalog = await this.createCatalog({ name, channel, sku, category });
    }
    return catalog.id;
  }

  private async ensureCatalogExists(catalogId: string): Promise<void> {
    const exists = await this.catalogRepository.exist({ where: { id: catalogId } });
    if (!exists) throw new NotFoundException(`Product catalog ${catalogId} not found`);
  }

  private async rebuildChunks(knowledgeId: string): Promise<void> {
    const knowledge = await this.findKnowledgeById(knowledgeId);
    await this.chunkRepository.delete({ knowledgeId });

    // Use v1.4 fields first, fall back to v1.3 question/answer for old records
    const bodyText = [
      knowledge.title || knowledge.question,
      knowledge.content || knowledge.answer,
      knowledge.plainTextContent,
    ]
      .filter(Boolean)
      .join('\n\n');

    const chunkContents = this.splitIntoChunks(bodyText);
    if (!chunkContents.length) return;

    const chunkEntities = chunkContents.map((content, index) =>
      this.chunkRepository.create({
        knowledgeId,
        languageCode: knowledge.languageCode,
        chunkIndex: index,
        content,
        keywords: this.extractKeywords(content),
        tokenCount: this.countTokens(content),
      }),
    );
    await this.chunkRepository.save(chunkEntities);
  }

  /**
   * Paragraph-first chunking with sentence-boundary splits for overlong paragraphs.
   * Short consecutive chunks are merged to avoid tiny context fragments.
   */
  private splitIntoChunks(text: string): string[] {
    const normalized = String(text || '').trim();
    if (!normalized) return [];

    // Split by paragraph breaks
    const paragraphs = normalized.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

    const rawChunks: string[] = [];
    for (const para of paragraphs) {
      if (para.length <= this.chunkSize) {
        rawChunks.push(para);
      } else {
        // Split overlong paragraph at sentence boundaries, then by char count
        const sentences = para.split(/(?<=[.!?。！？])\s+/);
        let cur = '';
        for (const sentence of sentences) {
          if ((cur + sentence).length > this.chunkSize && cur) {
            rawChunks.push(cur.trim());
            cur = sentence;
          } else {
            cur = cur ? `${cur} ${sentence}` : sentence;
          }
          // Safety: still too long → hard split
          while (cur.length > this.chunkSize) {
            rawChunks.push(cur.slice(0, this.chunkSize).trim());
            cur = cur.slice(this.chunkSize);
          }
        }
        if (cur.trim()) rawChunks.push(cur.trim());
      }
    }

    // Merge very short chunks into preceding chunk
    const merged: string[] = [];
    for (const chunk of rawChunks) {
      if (merged.length > 0 && chunk.length < this.minMergeLength) {
        merged[merged.length - 1] += '\n' + chunk;
      } else {
        merged.push(chunk);
      }
    }

    return merged.filter(Boolean);
  }

  private countTokens(text: string): number {
    return String(text || '').trim().split(/\s+/).filter(Boolean).length;
  }
}
