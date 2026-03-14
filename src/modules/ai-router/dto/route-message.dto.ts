import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RouteMessageDto {
  @IsString()
  @MaxLength(2000)
  messageText!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  translatedMessageZh?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  conversationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  messageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  languageCode?: string;
}
