import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum AIChatSessionStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum AIChatSessionType {
  CUSTOMER_SERVICE = 'customer_service',
  TECHNICAL_SUPPORT = 'technical_support',
  SALES = 'sales',
  GENERAL = 'general',
}

export class GetSessionsQueryDto {
  @ApiPropertyOptional({
    description: '会话状态',
    enum: AIChatSessionStatus,
    example: AIChatSessionStatus.ACTIVE,
  })
  @IsOptional()
  @IsEnum(AIChatSessionStatus)
  status?: AIChatSessionStatus;

  @ApiPropertyOptional({
    description: '会话类型',
    enum: AIChatSessionType,
    example: AIChatSessionType.CUSTOMER_SERVICE,
  })
  @IsOptional()
  @IsEnum(AIChatSessionType)
  type?: AIChatSessionType;

  @ApiPropertyOptional({
    description: '用户ID',
    example: 'user-123',
  })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional({
    description: '对话ID',
    example: 'conv-456',
  })
  @IsOptional()
  @IsString()
  conversationId?: string;

  @ApiPropertyOptional({
    description: '页码',
    minimum: 1,
    default: 1,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional({
    description: '每页数量',
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class SearchKnowledgeBaseQueryDto {
  @ApiProperty({
    description: '搜索关键词',
    example: '退货政策',
  })
  @IsString()
  query: string;

  @ApiPropertyOptional({
    description: '分类',
    example: 'policy',
  })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({
    description: '返回结果数量',
    minimum: 1,
    maximum: 50,
    default: 10,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(50)
  @Type(() => Number)
  limit?: number = 10;
}

export class TestIntentDetectionDto {
  @ApiProperty({
    description: '测试消息',
    example: '我想查询我的订单状态',
  })
  @IsString()
  message: string;

  @ApiPropertyOptional({
    description: '是否包含详细匹配信息',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  detailed?: boolean = false;
}

export class CloseSessionDto {
  @ApiPropertyOptional({
    description: '关闭原因',
    example: '问题已解决',
  })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({
    description: '会话总结',
    example: '用户咨询了订单状态，已提供解决方案',
  })
  @IsOptional()
  @IsString()
  summary?: string;
}

export class AIChatRequestDto {
  @ApiProperty({
    description: '用户消息',
    example: '你好，我想查询我的订单',
  })
  @IsString()
  message: string;

  @ApiPropertyOptional({
    description: '会话ID（如果已有会话）',
    example: 'session-123',
  })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({
    description: '用户ID',
    example: 'user-456',
  })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional({
    description: '对话ID',
    example: 'conv-789',
  })
  @IsOptional()
  @IsString()
  conversationId?: string;

  @ApiPropertyOptional({
    description: '渠道',
    example: 'web',
  })
  @IsOptional()
  @IsString()
  channel?: string;

  @ApiPropertyOptional({
    description: '上下文信息',
    example: { orderId: 'ORD-12345', product: '手机' },
  })
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiPropertyOptional({
    description: '元数据',
    example: { ip: '127.0.0.1', userAgent: 'Chrome' },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class AIChatResponseDto {
  @ApiProperty({
    description: 'AI回复消息',
    example: '您好，我可以帮您查询订单状态。请提供您的订单号。',
  })
  @IsString()
  message: string;

  @ApiProperty({
    description: '会话ID',
    example: 'session-123',
  })
  @IsString()
  sessionId: string;

  @ApiPropertyOptional({
    description: '检测到的意图',
    example: { name: '查询订单', confidence: 0.85 },
  })
  @IsOptional()
  @IsObject()
  intent?: {
    name: string;
    confidence: number;
    type?: string;
    slots?: Record<string, any>;
  };

  @ApiPropertyOptional({
    description: '相关建议',
    example: ['您可以查看订单历史', '联系客服获取更多帮助'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  suggestions?: string[];

  @ApiPropertyOptional({
    description: '元数据',
    example: { tokensUsed: 150, responseTime: 1200 },
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class SessionStatsQueryDto {
  @ApiPropertyOptional({
    description: '开始时间（ISO格式）',
    example: '2024-01-01T00:00:00Z',
  })
  @IsOptional()
  @IsString()
  startDate?: string;

  @ApiPropertyOptional({
    description: '结束时间（ISO格式）',
    example: '2024-12-31T23:59:59Z',
  })
  @IsOptional()
  @IsString()
  endDate?: string;

  @ApiPropertyOptional({
    description: '按渠道分组',
    example: 'web',
  })
  @IsOptional()
  @IsString()
  channel?: string;

  @ApiPropertyOptional({
    description: '按会话类型分组',
    enum: AIChatSessionType,
    example: AIChatSessionType.CUSTOMER_SERVICE,
  })
  @IsOptional()
  @IsEnum(AIChatSessionType)
  type?: AIChatSessionType;
}