import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { PRODUCT_KNOWLEDGE_TYPES } from '../enums/product-knowledge-type.enum';

export class CreateProductKnowledgeDto {
  @IsUUID()
  productId!: string;

  @IsIn(PRODUCT_KNOWLEDGE_TYPES)
  knowledgeType!: string;

  @IsString()
  title!: string;

  @IsString()
  content!: string;

  @IsOptional()
  @IsString()
  languageCode?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  priority?: number;
}
