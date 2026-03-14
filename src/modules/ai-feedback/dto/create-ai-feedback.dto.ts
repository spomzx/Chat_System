import { IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { AiFeedbackType } from '../enums/ai-feedback-type.enum';
import {
  AiFeedbackOperatorType,
  AiFeedbackSourceType,
} from '../enums/ai-feedback-source-type.enum';

export class CreateAiFeedbackDto {
  @IsString()
  @MaxLength(128)
  conversationId!: string;

  @IsString()
  @MaxLength(128)
  messageId!: string;

  @IsEnum(AiFeedbackSourceType)
  sourceType!: AiFeedbackSourceType;

  @IsString()
  @MaxLength(64)
  sourceId!: string;

  @IsEnum(AiFeedbackType)
  feedbackType!: AiFeedbackType;

  @IsOptional()
  @IsString()
  originalSuggestionText?: string;

  @IsOptional()
  @IsString()
  finalSentText?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  diffRatio?: number;

  @IsOptional()
  @IsEnum(AiFeedbackOperatorType)
  operatorType?: AiFeedbackOperatorType;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  operatorId?: string;

  @IsOptional()
  @IsString()
  reason?: string;
}