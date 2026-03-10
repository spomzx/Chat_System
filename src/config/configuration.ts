import * as Joi from 'joi';

export interface Configuration {
  NODE_ENV: string;
  PORT: number;
  DATABASE_TYPE: string;
  DATABASE_PATH: string;
  TYPEORM_SYNCHRONIZE: boolean;
  POSTGRES_HOST: string;
  POSTGRES_PORT: number;
  POSTGRES_USERNAME: string;
  POSTGRES_PASSWORD: string;
  POSTGRES_DATABASE: string;
  POSTGRES_SSL: boolean;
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
}

export const configuration = (): Configuration => ({
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '4000', 10),
  DATABASE_TYPE: process.env.DATABASE_TYPE || 'sqlite',
  DATABASE_PATH: process.env.DATABASE_PATH || 'chat_system.db',
  TYPEORM_SYNCHRONIZE: process.env.TYPEORM_SYNCHRONIZE
    ? process.env.TYPEORM_SYNCHRONIZE.toLowerCase() === 'true'
    : process.env.NODE_ENV !== 'production',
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
});

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(4000),
  DATABASE_TYPE: Joi.string().valid('sqlite', 'postgres').default('sqlite'),
  DATABASE_PATH: Joi.string().default('chat_system.db'),
  TYPEORM_SYNCHRONIZE: Joi.boolean().default(false),
  POSTGRES_HOST: Joi.string().default('localhost'),
  POSTGRES_PORT: Joi.number().port().default(5432),
  POSTGRES_USERNAME: Joi.string().default('postgres'),
  POSTGRES_PASSWORD: Joi.string().default(''),
  POSTGRES_DATABASE: Joi.string().default('chat_system'),
  POSTGRES_SSL: Joi.boolean().default(false),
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
});
