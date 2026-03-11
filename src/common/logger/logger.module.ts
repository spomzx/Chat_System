import * as Joi from 'joi';

export interface Configuration {
  NODE_ENV: string;
  PORT: number;
  DATABASE_TYPE: string;
  DATABASE_PATH: string;
  TYPEORM_SYNCHRONIZE: boolean;
  CORS_ORIGINS: string[];
  API_PREFIX: string;
  REQUEST_BODY_LIMIT: string;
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
    ? process.env.TYPEORM_SYNCHRONIZE.toLowerCase() === 'true'
    : process.env.NODE_ENV !== 'production',
  CORS_ORIGINS: process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',')
    : ['http://localhost:3000', 'http://localhost:4000'],
  API_PREFIX: process.env.API_PREFIX || 'api',
  REQUEST_BODY_LIMIT: process.env.REQUEST_BODY_LIMIT || '10mb',
});

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(4000),
  DATABASE_TYPE: Joi.string().valid('sqlite', 'postgres').optional(),
  DATABASE_PATH: Joi.string().default('chat_system.db'),
  TYPEORM_SYNCHRONIZE: Joi.boolean().default(false),
  CORS_ORIGINS: Joi.string().optional(),
  API_PREFIX: Joi.string().default('api'),
  REQUEST_BODY_LIMIT: Joi.string().default('10mb'),
});
