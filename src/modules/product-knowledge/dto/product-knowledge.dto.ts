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
import { SUPPORTED_KNOWLEDGE_LANGUAGES } from '../interfaces/product-knowledge.interfaces';

export class CreateProductCatalogDto {
  @IsString()
  name: string;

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
}

export class UpdateProductCatalogDto {
  @IsOptional()
  @IsString()
  name?: string;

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

  @IsString()
  question: string;

  @IsString()
  answer: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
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
  question?: string;

  @IsOptional()
  @IsString()
  answer?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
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
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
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
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  topK?: number;
}
