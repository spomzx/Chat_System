import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  IKnowledgeRetriever,
  KnowledgeRetrieverInput,
  KnowledgeRetrieverResult,
} from '../../ai/contracts/knowledge-retriever.contract';
import { CreateProductCatalogDto, CreateProductKnowledgeDto, UpdateProductCatalogDto, UpdateProductKnowledgeDto } from './dto/product-knowledge.dto';
import { ProductCatalog } from './entities/product-catalog.entity';
import { ProductKnowledgeChunk } from './entities/product-knowledge-chunk.entity';
import { ProductKnowledge } from './entities/product-knowledge.entity';
import { SupportedKnowledgeLanguage } from './interfaces/product-knowledge.interfaces';

export type ProductKnowledgeSnippet = {
  id: string;
  catalogId: string;
  productName: string;
  sku?: string;
  category?: string;
  languageCode: string;
  question: string;
  answer: string;
  tags: string[];
};

@Injectable()
export class ProductKnowledgeService implements IKnowledgeRetriever {
  private readonly chunkSize = 400;

  constructor(
    @InjectRepository(ProductCatalog)
    private readonly catalogRepository: Repository<ProductCatalog>,
    @InjectRepository(ProductKnowledge)
    private readonly knowledgeRepository: Repository<ProductKnowledge>,
    @InjectRepository(ProductKnowledgeChunk)
    private readonly chunkRepository: Repository<ProductKnowledgeChunk>,
  ) {}

  async createCatalog(input: CreateProductCatalogDto): Promise<ProductCatalog> {
    const catalog = this.catalogRepository.create({
      name: String(input.name || '').trim(),
      channel: String(input.channel || '').trim() || undefined,
      sku: String(input.sku || '').trim() || undefined,
      category: String(input.category || '').trim() || undefined,
      enabled: input.enabled === undefined ? true : Boolean(input.enabled),
    });
    return this.catalogRepository.save(catalog);
  }

  async listCatalogs(filters?: {
    channel?: string;
    enabled?: boolean;
  }): Promise<ProductCatalog[]> {
    const where: Record<string, unknown> = {};
    if (filters?.channel) where.channel = filters.channel;
    if (typeof filters?.enabled === 'boolean') where.enabled = filters.enabled;

    return this.catalogRepository.find({
      where: Object.keys(where).length ? where : undefined,
      order: { updatedAt: 'DESC' },
    });
  }

  async updateCatalog(
    id: string,
    patch: UpdateProductCatalogDto,
  ): Promise<ProductCatalog> {
    const item = await this.catalogRepository.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Product catalog ${id} not found`);
    }

    if (patch.name !== undefined) item.name = String(patch.name || '').trim();
    if (patch.channel !== undefined) {
      item.channel = String(patch.channel || '').trim() || undefined;
    }
    if (patch.sku !== undefined) {
      item.sku = String(patch.sku || '').trim() || undefined;
    }
    if (patch.category !== undefined) {
      item.category = String(patch.category || '').trim() || undefined;
    }
    if (patch.enabled !== undefined) {
      item.enabled = Boolean(patch.enabled);
    }

    return this.catalogRepository.save(item);
  }

  async deleteCatalog(id: string): Promise<{ ok: boolean }> {
    const result = await this.catalogRepository.delete({ id });
    return { ok: Boolean(result.affected && result.affected > 0) };
  }

  async create(input: CreateProductKnowledgeDto): Promise<ProductKnowledge> {
    const catalogId = await this.resolveCatalogId(input);
    const languageCode = this.resolveLanguageCode(input.languageCode, input.language);
    const entity = this.knowledgeRepository.create({
      catalogId,
      languageCode,
      question: String(input.question || '').trim(),
      answer: String(input.answer || '').trim(),
      tags: this.normalizeTags(input.tags),
      enabled: input.enabled === undefined ? true : Boolean(input.enabled),
    });
    const saved = await this.knowledgeRepository.save(entity);
    await this.rebuildChunks(saved.id);
    return this.findKnowledgeById(saved.id);
  }

  async list(filters?: {
    channel?: string;
    languageCode?: string;
    enabled?: boolean;
    catalogId?: string;
  }): Promise<ProductKnowledge[]> {
    const query = this.knowledgeRepository
      .createQueryBuilder('knowledge')
      .leftJoinAndSelect('knowledge.catalog', 'catalog')
      .orderBy('knowledge.updatedAt', 'DESC');

    if (filters?.catalogId) {
      query.andWhere('knowledge.catalogId = :catalogId', {
        catalogId: filters.catalogId,
      });
    }
    if (filters?.channel) {
      query.andWhere('catalog.channel = :channel', { channel: filters.channel });
    }
    if (filters?.languageCode) {
      query.andWhere('knowledge.languageCode = :languageCode', {
        languageCode: filters.languageCode,
      });
    }
    if (typeof filters?.enabled === 'boolean') {
      query.andWhere('knowledge.enabled = :enabled', { enabled: filters.enabled });
    }

    return query.getMany();
  }

  async update(id: string, patch: UpdateProductKnowledgeDto): Promise<ProductKnowledge> {
    const item = await this.knowledgeRepository.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Product knowledge ${id} not found`);
    }

    let needsChunkRebuild = false;
    if (patch.catalogId !== undefined) {
      await this.ensureCatalogExists(patch.catalogId);
      item.catalogId = patch.catalogId;
    }
    if (patch.languageCode !== undefined) {
      item.languageCode = patch.languageCode as SupportedKnowledgeLanguage;
      needsChunkRebuild = true;
    }
    if (patch.language !== undefined) {
      item.languageCode = patch.language as SupportedKnowledgeLanguage;
      needsChunkRebuild = true;
    }
    if (patch.question !== undefined) {
      item.question = String(patch.question || '').trim();
      needsChunkRebuild = true;
    }
    if (patch.answer !== undefined) {
      item.answer = String(patch.answer || '').trim();
      needsChunkRebuild = true;
    }
    if (patch.tags !== undefined) {
      item.tags = this.normalizeTags(patch.tags);
    }
    if (patch.enabled !== undefined) {
      item.enabled = Boolean(patch.enabled);
    }

    await this.knowledgeRepository.save(item);
    if (needsChunkRebuild) {
      await this.rebuildChunks(item.id);
    }
    return this.findKnowledgeById(item.id);
  }

  async delete(id: string): Promise<{ ok: boolean }> {
    const result = await this.knowledgeRepository.delete({ id });
    return { ok: Boolean(result.affected && result.affected > 0) };
  }

  async searchKnowledge(input: {
    channel?: string;
    languageCode?: string;
    query: string;
    limit?: number;
  }): Promise<ProductKnowledgeSnippet[]> {
    const query = String(input.query || '').trim();
    if (!query) return [];

    const records = await this.list({
      channel: String(input.channel || '').trim() || undefined,
      languageCode: String(input.languageCode || '').trim() || undefined,
      enabled: true,
    });

    const terms = this.extractTerms(query);
    const scored = records
      .map((item) => ({ item, score: this.scoreItem(item, query, terms) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, Math.min(Number(input.limit || 3), 10)));

    return scored.map(({ item }) => ({
      id: item.id,
      catalogId: item.catalogId,
      productName: item.catalog?.name || 'Unknown Product',
      sku: item.catalog?.sku,
      category: item.catalog?.category,
      languageCode: item.languageCode,
      question: item.question,
      answer: item.answer,
      tags: Array.isArray(item.tags) ? item.tags : [],
    }));
  }

  async retrieve(
    input: KnowledgeRetrieverInput,
  ): Promise<KnowledgeRetrieverResult[]> {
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
      where: {
        knowledgeId: In(entries.map((entry) => entry.id)),
      },
      order: { chunkIndex: 'ASC' },
    });

    const scoreMap = new Map(entries.map((entry, index) => [entry.id, 100 - index * 10]));
    return chunks
      .map((chunk) => ({
        id: chunk.id,
        content: chunk.content,
        score: scoreMap.get(chunk.knowledgeId) || 1,
        metadata: {
          knowledgeId: chunk.knowledgeId,
          chunkIndex: chunk.chunkIndex,
          languageCode: chunk.languageCode,
        },
      }))
      .slice(0, Math.max(1, Math.min(Number(input.topK || 3), 10)));
  }

  async getKnowledgeContextForMessage(
    query: string,
    languageCode?: string,
    channel?: string,
  ): Promise<string> {
    const retrieved = await this.retrieve({
      query,
      languageCode,
      channel,
      topK: 3,
    });

    if (!retrieved.length) {
      return '';
    }

    return retrieved.map((item, index) => `#${index + 1} ${item.content}`).join('\n');
  }

  private extractTerms(text: string): string[] {
    const lower = text.toLowerCase();
    const asciiTerms = lower
      .split(/[^a-z0-9]+/i)
      .map((x) => x.trim())
      .filter((x) => x.length >= 2);

    const cjkTerms = (text.match(/[\u4e00-\u9fff]{2,}/g) || []).map((x) => x.trim());
    return Array.from(new Set([...asciiTerms, ...cjkTerms]));
  }

  private scoreItem(item: ProductKnowledge, fullQuery: string, terms: string[]): number {
    const haystack = [
      item.catalog?.name,
      item.catalog?.sku,
      item.catalog?.category,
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
    }

    if (item.catalog?.name && q.includes(String(item.catalog.name).toLowerCase())) {
      score += 4;
    }
    if (item.catalog?.sku && q.includes(String(item.catalog.sku).toLowerCase())) {
      score += 4;
    }

    return score;
  }

  private async findKnowledgeById(id: string): Promise<ProductKnowledge> {
    const item = await this.knowledgeRepository.findOne({
      where: { id },
      relations: { catalog: true },
    });
    if (!item) {
      throw new NotFoundException(`Product knowledge ${id} not found`);
    }
    return item;
  }

  private normalizeTags(input?: string[]): string[] {
    if (!Array.isArray(input)) return [];
    return Array.from(
      new Set(input.map((x) => String(x || '').trim()).filter(Boolean)),
    );
  }

  private resolveLanguageCode(
    languageCode?: string,
    fallbackLanguage?: string,
  ): SupportedKnowledgeLanguage {
    const value = String(languageCode || fallbackLanguage || '').trim();
    if (!value) {
      throw new BadRequestException('languageCode is required');
    }
    return value as SupportedKnowledgeLanguage;
  }

  private async resolveCatalogId(input: CreateProductKnowledgeDto): Promise<string> {
    if (input.catalogId) {
      await this.ensureCatalogExists(input.catalogId);
      return input.catalogId;
    }

    const name = String(input.productName || '').trim();
    if (!name) {
      throw new BadRequestException('catalogId or productName is required');
    }

    const channel = String(input.channel || '').trim() || undefined;
    const sku = String(input.sku || '').trim() || undefined;
    const category = String(input.category || '').trim() || undefined;

    let catalog = await this.catalogRepository.findOne({
      where: {
        name,
        channel,
        sku,
      },
    });

    if (!catalog) {
      catalog = await this.createCatalog({
        name,
        channel,
        sku,
        category,
      });
    }

    return catalog.id;
  }

  private async ensureCatalogExists(catalogId: string): Promise<void> {
    const exists = await this.catalogRepository.exist({ where: { id: catalogId } });
    if (!exists) {
      throw new NotFoundException(`Product catalog ${catalogId} not found`);
    }
  }

  private async rebuildChunks(knowledgeId: string): Promise<void> {
    const knowledge = await this.findKnowledgeById(knowledgeId);
    await this.chunkRepository.delete({ knowledgeId });

    const chunkContents = this.buildChunksFromText(
      `Q: ${knowledge.question}\nA: ${knowledge.answer}`,
    );

    if (!chunkContents.length) {
      return;
    }

    const chunkEntities = chunkContents.map((content, index) =>
      this.chunkRepository.create({
        knowledgeId,
        languageCode: knowledge.languageCode,
        chunkIndex: index,
        content,
        tokenCount: this.countTokens(content),
      }),
    );
    await this.chunkRepository.save(chunkEntities);
  }

  private buildChunksFromText(text: string): string[] {
    const normalized = String(text || '').trim();
    if (!normalized) return [];

    const chunks: string[] = [];
    let start = 0;
    while (start < normalized.length) {
      const end = Math.min(start + this.chunkSize, normalized.length);
      chunks.push(normalized.slice(start, end).trim());
      start = end;
    }

    return chunks.filter(Boolean);
  }

  private countTokens(text: string): number {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    return words.length;
  }
}
