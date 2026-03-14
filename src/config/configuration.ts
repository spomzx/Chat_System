import * as Joi from 'joi';
import { FeatureFlags, resolveFeatureFlags } from './features.config';

export interface Configuration {
  NODE_ENV: string;
  PORT: number;
  DATABASE_TYPE: string;
  DATABASE_PATH: string;
  TYPEORM_SYNCHRONIZE: boolean;
  TYPEORM_LOGGING: boolean;
  POSTGRES_HOST: string;
  POSTGRES_PORT: number;
  POSTGRES_USERNAME: string;
  POSTGRES_PASSWORD: string;
  POSTGRES_DATABASE: string;
  POSTGRES_SSL: boolean;
  POSTGRES_SSL_REJECT_UNAUTHORIZED: boolean;
  POSTGRES_POOL_MIN: number;
  POSTGRES_POOL_MAX: number;
  POSTGRES_CONNECTION_TIMEOUT_MS: number;
  POSTGRES_IDLE_TIMEOUT_MS: number;
  SQLITE_ENABLE_WAL: boolean;
  SQLITE_BUSY_ERROR_RETRY: number;
  SQLITE_BUSY_TIMEOUT_MS: number;
  CORS_ORIGINS: string[];
  API_PREFIX: string;
  REQUEST_BODY_LIMIT: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  LOG_LEVEL: string;
  LOG_DIR: string;
  AUTO_REPLY_ENABLED: boolean;
  AUTO_REPLY_DELAY_MS: number;
  AUTO_REPLY_DEFAULT_TEXT: string;
  THROTTLE_TTL: number;
  THROTTLE_LIMIT: number;
  HEALTH_MEMORY_THRESHOLD: number;
  HEALTH_DISK_THRESHOLD: number;
  HEALTH_DISK_PATH: string;
  SENTRY_DSN: string;
  SENTRY_ENVIRONMENT: string;
  SENTRY_TRACES_SAMPLE_RATE: number;
  FEATURE_AGENT: boolean;
  FEATURE_ORDER: boolean;
  FEATURE_DASHBOARD: boolean;
  FEATURE_ANALYTICS: boolean;
  FEATURE_LOGS: boolean;
  FEATURE_DATA_EXPORT: boolean;
  FEATURE_MQ: boolean;
  FEATURE_TRANSLATION_QUEUE: boolean;
  FEATURE_SEND_QUEUE: boolean;
  FEATURE_AI_ROUTER: boolean;
  FEATURE_AI_REPLY_SUGGESTION: boolean;
  FEATURE_AUTO_REPLY: boolean;
  REDIS_HOST: string;
  REDIS_PORT: number;
  REDIS_PASSWORD: string;
  REDIS_DB: number;
  REDIS_TLS: boolean;
  QUEUE_LOCAL_MODE: boolean;
  DEFAULT_TRANSLATION_PROVIDER: string;
  DEFAULT_TRANSLATION_MODE: string;
  DEFAULT_AGENT_LANGUAGE: string;
  TIKTOK_WEBHOOK_SECRET: string;
  TIKTOK_ACCESS_TOKEN: string;
  TIKTOK_APP_KEY: string;
  TIKTOK_APP_SECRET: string;
  TIKTOK_API_BASE_URL: string;
  TIKTOK_SEND_PATH: string;
  TIKTOK_DEFAULT_ACCOUNT_NAME: string;
  TIKTOK_DEFAULT_EXTERNAL_ACCOUNT_ID: string;
  /** real = 真实渠道 | mock = Sandbox Sender（本地/测试环境） */
  OUTBOUND_SENDER_MODE: 'real' | 'mock';
  features: FeatureFlags;
}

export const configuration = (): Configuration => ({
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '4000', 10),
  DATABASE_TYPE:
    process.env.DATABASE_TYPE ||
    ((process.env.NODE_ENV || 'development') === 'production'
      ? 'postgres'
      : 'sqlite'),
  DATABASE_PATH: process.env.DATABASE_PATH || 'chat_system.db',
  TYPEORM_SYNCHRONIZE: process.env.TYPEORM_SYNCHRONIZE
    ? ['1', 'true', 'yes', 'on'].includes(
        process.env.TYPEORM_SYNCHRONIZE.toLowerCase(),
      )
    : false,
  TYPEORM_LOGGING: process.env.TYPEORM_LOGGING
    ? ['1', 'true', 'yes', 'on'].includes(
        process.env.TYPEORM_LOGGING.toLowerCase(),
      )
    : (process.env.NODE_ENV || 'development') !== 'production',
  POSTGRES_HOST: process.env.POSTGRES_HOST || 'localhost',
  POSTGRES_PORT: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  POSTGRES_USERNAME: process.env.POSTGRES_USERNAME || 'postgres',
  POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD || '',
  POSTGRES_DATABASE: process.env.POSTGRES_DATABASE || 'chat_system',
  POSTGRES_SSL: process.env.POSTGRES_SSL
    ? ['1', 'true', 'yes', 'on'].includes(
        process.env.POSTGRES_SSL.toLowerCase(),
      )
    : false,
  POSTGRES_SSL_REJECT_UNAUTHORIZED: process.env
    .POSTGRES_SSL_REJECT_UNAUTHORIZED
    ? ['1', 'true', 'yes', 'on'].includes(
        process.env.POSTGRES_SSL_REJECT_UNAUTHORIZED.toLowerCase(),
      )
    : true,
  POSTGRES_POOL_MIN: parseInt(process.env.POSTGRES_POOL_MIN || '2', 10),
  POSTGRES_POOL_MAX: parseInt(process.env.POSTGRES_POOL_MAX || '20', 10),
  POSTGRES_CONNECTION_TIMEOUT_MS: parseInt(
    process.env.POSTGRES_CONNECTION_TIMEOUT_MS || '5000',
    10,
  ),
  POSTGRES_IDLE_TIMEOUT_MS: parseInt(
    process.env.POSTGRES_IDLE_TIMEOUT_MS || '30000',
    10,
  ),
  SQLITE_ENABLE_WAL: process.env.SQLITE_ENABLE_WAL
    ? ['1', 'true', 'yes', 'on'].includes(
        process.env.SQLITE_ENABLE_WAL.toLowerCase(),
      )
    : true,
  SQLITE_BUSY_ERROR_RETRY: parseInt(
    process.env.SQLITE_BUSY_ERROR_RETRY || '50',
    10,
  ),
  SQLITE_BUSY_TIMEOUT_MS: parseInt(
    process.env.SQLITE_BUSY_TIMEOUT_MS || '3000',
    10,
  ),
  CORS_ORIGINS: process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',')
    : ['http://localhost:3000', 'http://localhost:4000'],
  API_PREFIX: process.env.API_PREFIX || 'api',
  REQUEST_BODY_LIMIT: process.env.REQUEST_BODY_LIMIT || '10mb',
  JWT_SECRET: process.env.JWT_SECRET || 'change_this_to_a_strong_secret',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
  LOG_DIR: process.env.LOG_DIR || 'logs',
  AUTO_REPLY_ENABLED: process.env.AUTO_REPLY_ENABLED
    ? ['1', 'true', 'yes', 'on'].includes(
        process.env.AUTO_REPLY_ENABLED.toLowerCase(),
      )
    : false,
  AUTO_REPLY_DELAY_MS: parseInt(process.env.AUTO_REPLY_DELAY_MS || '0', 10),
  AUTO_REPLY_DEFAULT_TEXT:
    process.env.AUTO_REPLY_DEFAULT_TEXT ||
    '您好，已收到您的消息，我们会尽快回复您。',
  THROTTLE_TTL: parseInt(process.env.THROTTLE_TTL || '60', 10),
  THROTTLE_LIMIT: parseInt(process.env.THROTTLE_LIMIT || '100', 10),
  HEALTH_MEMORY_THRESHOLD: parseInt(
    process.env.HEALTH_MEMORY_THRESHOLD || '157286400',
    10,
  ), // 150MB
  HEALTH_DISK_THRESHOLD: parseFloat(process.env.HEALTH_DISK_THRESHOLD || '0.9'),
  HEALTH_DISK_PATH: process.env.HEALTH_DISK_PATH || process.cwd(),
  SENTRY_DSN: process.env.SENTRY_DSN || '',
  SENTRY_ENVIRONMENT:
    process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
  SENTRY_TRACES_SAMPLE_RATE: parseFloat(
    process.env.SENTRY_TRACES_SAMPLE_RATE || '0.1',
  ),
  FEATURE_AGENT: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_AGENT || 'false').toLowerCase(),
  ),
  FEATURE_ORDER: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_ORDER || 'false').toLowerCase(),
  ),
  FEATURE_DASHBOARD: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_DASHBOARD || 'false').toLowerCase(),
  ),
  FEATURE_ANALYTICS: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_ANALYTICS || 'false').toLowerCase(),
  ),
  FEATURE_LOGS: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_LOGS || 'false').toLowerCase(),
  ),
  FEATURE_DATA_EXPORT: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_DATA_EXPORT || 'false').toLowerCase(),
  ),
  FEATURE_MQ: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_MQ || 'false').toLowerCase(),
  ),
  FEATURE_TRANSLATION_QUEUE: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_TRANSLATION_QUEUE || 'false').toLowerCase(),
  ),
  FEATURE_SEND_QUEUE: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_SEND_QUEUE || 'false').toLowerCase(),
  ),
  FEATURE_AI_ROUTER: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_AI_ROUTER || 'false').toLowerCase(),
  ),
  FEATURE_AI_REPLY_SUGGESTION: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_AI_REPLY_SUGGESTION || 'false').toLowerCase(),
  ),
  FEATURE_AUTO_REPLY: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.FEATURE_AUTO_REPLY || 'false').toLowerCase(),
  ),
  REDIS_HOST: process.env.REDIS_HOST || 'localhost',
  REDIS_PORT: parseInt(process.env.REDIS_PORT || '6379', 10),
  REDIS_PASSWORD: process.env.REDIS_PASSWORD || '',
  REDIS_DB: parseInt(process.env.REDIS_DB || '0', 10),
  REDIS_TLS: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.REDIS_TLS || 'false').toLowerCase(),
  ),
  QUEUE_LOCAL_MODE: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.QUEUE_LOCAL_MODE || 'false').toLowerCase(),
  ),
  DEFAULT_TRANSLATION_PROVIDER:
    process.env.DEFAULT_TRANSLATION_PROVIDER || 'default',
  DEFAULT_TRANSLATION_MODE: process.env.DEFAULT_TRANSLATION_MODE || 'auto',
  DEFAULT_AGENT_LANGUAGE: process.env.DEFAULT_AGENT_LANGUAGE || 'zh-CN',
  TIKTOK_WEBHOOK_SECRET: process.env.TIKTOK_WEBHOOK_SECRET || '',
  TIKTOK_ACCESS_TOKEN: process.env.TIKTOK_ACCESS_TOKEN || '',
  TIKTOK_APP_KEY: process.env.TIKTOK_APP_KEY || '',
  TIKTOK_APP_SECRET: process.env.TIKTOK_APP_SECRET || '',
  TIKTOK_API_BASE_URL: process.env.TIKTOK_API_BASE_URL || '',
  TIKTOK_SEND_PATH:
    process.env.TIKTOK_SEND_PATH || '/open_api/v1.3/customer_service/message/send',
  TIKTOK_DEFAULT_ACCOUNT_NAME:
    process.env.TIKTOK_DEFAULT_ACCOUNT_NAME || 'TikTok Channel',
  TIKTOK_DEFAULT_EXTERNAL_ACCOUNT_ID:
    process.env.TIKTOK_DEFAULT_EXTERNAL_ACCOUNT_ID || 'tiktok_default',
  OUTBOUND_SENDER_MODE:
    (process.env.OUTBOUND_SENDER_MODE || 'real').toLowerCase() === 'mock'
      ? 'mock'
      : 'real',
  features: resolveFeatureFlags(process.env),
});

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(4000),
  DATABASE_TYPE: Joi.string().valid('sqlite', 'postgres').optional(),
  DATABASE_PATH: Joi.string().default('chat_system.db'),
  TYPEORM_SYNCHRONIZE: Joi.boolean().default(false),
  TYPEORM_LOGGING: Joi.boolean().default(false),
  POSTGRES_HOST: Joi.string().default('localhost'),
  POSTGRES_PORT: Joi.number().port().default(5432),
  POSTGRES_USERNAME: Joi.string().default('postgres'),
  POSTGRES_PASSWORD: Joi.string().default(''),
  POSTGRES_DATABASE: Joi.string().default('chat_system'),
  POSTGRES_SSL: Joi.boolean().default(false),
  POSTGRES_SSL_REJECT_UNAUTHORIZED: Joi.boolean().default(true),
  POSTGRES_POOL_MIN: Joi.number().min(0).default(2),
  POSTGRES_POOL_MAX: Joi.number().min(1).default(20),
  POSTGRES_CONNECTION_TIMEOUT_MS: Joi.number().min(1000).default(5000),
  POSTGRES_IDLE_TIMEOUT_MS: Joi.number().min(1000).default(30000),
  SQLITE_ENABLE_WAL: Joi.boolean().default(true),
  SQLITE_BUSY_ERROR_RETRY: Joi.number().min(0).default(50),
  SQLITE_BUSY_TIMEOUT_MS: Joi.number().min(0).default(3000),
  CORS_ORIGINS: Joi.string().optional(),
  API_PREFIX: Joi.string().default('api'),
  REQUEST_BODY_LIMIT: Joi.string().default('10mb'),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default('7d'),
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'info', 'debug', 'verbose')
    .default('info'),
  LOG_DIR: Joi.string().default('logs'),
  AUTO_REPLY_ENABLED: Joi.boolean().default(false),
  AUTO_REPLY_DELAY_MS: Joi.number().min(0).default(0),
  AUTO_REPLY_DEFAULT_TEXT: Joi.string().default(
    '您好，已收到您的消息，我们会尽快回复您。',
  ),
  THROTTLE_TTL: Joi.number().min(1).default(60),
  THROTTLE_LIMIT: Joi.number().min(1).default(100),
  HEALTH_MEMORY_THRESHOLD: Joi.number().min(10485760).default(157286400), // 至少10MB，默认150MB
  HEALTH_DISK_THRESHOLD: Joi.number().min(0.1).max(1).default(0.9),
  HEALTH_DISK_PATH: Joi.string().default(process.cwd()),
  SENTRY_DSN: Joi.string().uri().allow('').default(''),
  SENTRY_ENVIRONMENT: Joi.string().default('development'),
  SENTRY_TRACES_SAMPLE_RATE: Joi.number().min(0).max(1).default(0.1),
  FEATURE_AGENT: Joi.boolean().default(false),
  FEATURE_ORDER: Joi.boolean().default(false),
  FEATURE_DASHBOARD: Joi.boolean().default(false),
  FEATURE_ANALYTICS: Joi.boolean().default(false),
  FEATURE_LOGS: Joi.boolean().default(false),
  FEATURE_DATA_EXPORT: Joi.boolean().default(false),
  FEATURE_MQ: Joi.boolean().default(false),
  FEATURE_TRANSLATION_QUEUE: Joi.boolean().default(false),
  FEATURE_SEND_QUEUE: Joi.boolean().default(false),
  FEATURE_AI_ROUTER: Joi.boolean().default(false),
  FEATURE_AI_REPLY_SUGGESTION: Joi.boolean().default(false),
  FEATURE_AUTO_REPLY: Joi.boolean().default(false),
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().port().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').default(''),
  REDIS_DB: Joi.number().min(0).default(0),
  REDIS_TLS: Joi.boolean().default(false),
  QUEUE_LOCAL_MODE: Joi.boolean().default(false),
  DEFAULT_TRANSLATION_PROVIDER: Joi.string().default('default'),
  DEFAULT_TRANSLATION_MODE: Joi.string().valid('auto', 'review', 'disabled').default('auto'),
  DEFAULT_AGENT_LANGUAGE: Joi.string().default('zh-CN'),
  TIKTOK_WEBHOOK_SECRET: Joi.string().allow('').default(''),
  TIKTOK_ACCESS_TOKEN: Joi.string().allow('').default(''),
  TIKTOK_APP_KEY: Joi.string().allow('').default(''),
  TIKTOK_APP_SECRET: Joi.string().allow('').default(''),
  TIKTOK_API_BASE_URL: Joi.string().allow('').default(''),
  TIKTOK_SEND_PATH: Joi.string().allow('').default('/open_api/v1.3/customer_service/message/send'),
  TIKTOK_DEFAULT_ACCOUNT_NAME: Joi.string().allow('').default('TikTok Channel'),
  TIKTOK_DEFAULT_EXTERNAL_ACCOUNT_ID: Joi.string().allow('').default('tiktok_default'),
  OUTBOUND_SENDER_MODE: Joi.string().valid('real', 'mock').default('real'),
});
