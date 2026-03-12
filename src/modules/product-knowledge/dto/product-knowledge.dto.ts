import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SUPPORTED_KNOWLEDGE_LANGUAGES,
  SUPPORTED_KNOWLEDGE_TYPES,
  CATALOG_STATUS_VALUES,
  CATALOG_SOURCE_TYPES,
} from '../interfaces/product-knowledge.interfaces';

export class CreateProductCatalogDto {
  /** v1.3 compat: same as productName */
  @IsOptional()
  @IsString()
  name?: string;

  /** v1.4 primary display name */
  @IsOptional()
  @IsString()
  productName?: string;

  @IsOptional()
  @IsString()
  channel?: string;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  // v1.4 fields
  @IsOptional()
  @IsString()
  externalProductId?: string;

  @IsOptional()
  @IsString()
  channelAccountId?: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsIn(CATALOG_STATUS_VALUES)
  status?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_LANGUAGES)
  defaultLanguage?: string;

  @IsOptional()
  @IsIn(CATALOG_SOURCE_TYPES)
  sourceType?: string;
}

export class UpdateProductCatalogDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  productName?: string;

  @IsOptional()
  @IsString()
  channel?: string;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  externalProductId?: string;

  @IsOptional()
  @IsString()
  channelAccountId?: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsIn(CATALOG_STATUS_VALUES)
  status?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_LANGUAGES)
  defaultLanguage?: string;

  @IsOptional()
  @IsIn(CATALOG_SOURCE_TYPES)
  sourceType?: string;
}

export class CreateProductKnowledgeDto {
  @IsOptional()
  @IsUUID()
  catalogId?: string;

  @IsOptional()
  @IsString()
  productName?: string;

  @IsOptional()
  @IsString()
  channel?: string;

  @IsOptional()
  @IsString()
  sku?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_LANGUAGES)
  languageCode?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_LANGUAGES)
  language?: string;

  /** v1.4 primary title; falls back to question for AI compat */
  @IsOptional()
  @IsString()
  title?: string;

  /** v1.4 primary content; falls back to answer for AI compat */
  @IsOptional()
  @IsString()
  content?: string;

  /** v1.3 compat: still accepted, mirrored from title if omitted */
  @IsOptional()
  @IsString()
  question?: string;

  /** v1.3 compat: still accepted, mirrored from content if omitted */
  @IsOptional()
  @IsString()
  answer?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_TYPES)
  knowledgeType?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  priority?: number;

  @IsOptional()
  @IsString()
  sourceType?: string;
}

export class UpdateProductKnowledgeDto {
  @IsOptional()
  @IsUUID()
  catalogId?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_LANGUAGES)
  languageCode?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_LANGUAGES)
  language?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  question?: string;

  @IsOptional()
  @IsString()
  answer?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_TYPES)
  knowledgeType?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  priority?: number;

  @IsOptional()
  @IsString()
  sourceType?: string;
}

export class SearchKnowledgeDto {
  @IsOptional()
  @IsString()
  channel?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_LANGUAGES)
  languageCode?: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_LANGUAGES)
  language?: string;

  @IsString()
  query: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_TYPES)
  knowledgeType?: string;

  @IsOptional()
  @IsUUID()
  catalogId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;
}

export class RetrieveKnowledgeDto {
  @IsString()
  query: string;

  @IsOptional()
  @IsIn(SUPPORTED_KNOWLEDGE_LANGUAGES)
  languageCode?: string;

  @IsOptional()
  @IsString()
  channel?: string;

  @IsOptional()
  @IsUUID()
  catalogId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  topK?: number;
}

/** Used for GET /search query params */
export class SearchQueryDto extends SearchKnowledgeDto {}

/** Used for GET /retrieve query params */
export class RetrieveQueryDto extends RetrieveKnowledgeDto {}
