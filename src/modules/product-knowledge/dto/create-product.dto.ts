import { IsIn, IsOptional, IsString } from 'class-validator';

export class CreateProductDto {
  @IsString()
  productId!: string;

  @IsString()
  sku!: string;

  @IsString()
  productName!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';
}
