import { IsOptional, IsString } from 'class-validator';

export class EvaluateSafetyDto {
  @IsString()
  message: string;

  @IsOptional()
  @IsString()
  conversationId?: string;

  @IsOptional()
  @IsString()
  messageId?: string;

  @IsOptional()
  @IsString()
  detectedIntent?: string;
}
