import { configuration, validationSchema } from './configuration';

describe('Configuration', () => {
  describe('configuration', () => {
    it('should return default configuration when no environment variables', () => {
      // 保存原始环境变量
      const originalEnv = { ...process.env };

      // 清除环境变量
      Object.keys(process.env).forEach((key) => {
        if (
          key.startsWith('NODE_') ||
          key.startsWith('DATABASE_') ||
          key.startsWith('POSTGRES_') ||
          key.startsWith('CORS_') ||
          key.startsWith('API_') ||
          key.startsWith('JWT_') ||
          key.startsWith('LOG_') ||
          key.startsWith('AUTO_') ||
          key.startsWith('THROTTLE_') ||
          key.startsWith('HEALTH_') ||
          key.startsWith('SENTRY_')
        ) {
          delete process.env[key];
        }
      });

      const config = configuration();

      expect(config.NODE_ENV).toBe('development');
      expect(config.PORT).toBe(4000);
      expect(config.DATABASE_TYPE).toBe('sqlite');
      expect(config.DATABASE_PATH).toBe('chat_system.db');
      expect(config.TYPEORM_SYNCHRONIZE).toBe(true); // NODE_ENV is development
      expect(config.CORS_ORIGINS).toEqual([
        'http://localhost:3000',
        'http://localhost:4000',
      ]);
      expect(config.API_PREFIX).toBe('api');
      expect(config.JWT_SECRET).toBe('change_this_to_a_strong_secret');
      expect(config.LOG_LEVEL).toBe('info');
      expect(config.AUTO_REPLY_ENABLED).toBe(false);
      expect(config.THROTTLE_TTL).toBe(60);
      expect(config.THROTTLE_LIMIT).toBe(100);
      expect(config.SENTRY_DSN).toBe('');
      expect(config.SENTRY_ENVIRONMENT).toBe('development');
      expect(config.SENTRY_TRACES_SAMPLE_RATE).toBe(0.1);

      // 恢复环境变量
      Object.assign(process.env, originalEnv);
    });

    it('should use environment variables when provided', () => {
      const originalEnv = { ...process.env };

      process.env.NODE_ENV = 'production';
      process.env.PORT = '3000';
      process.env.DATABASE_TYPE = 'postgres';
      process.env.DATABASE_PATH = 'test.db';
      process.env.CORS_ORIGINS = 'http://example.com,http://test.com';
      process.env.API_PREFIX = 'v1';
      process.env.JWT_SECRET = 'test_secret';
      process.env.LOG_LEVEL = 'debug';
      process.env.AUTO_REPLY_ENABLED = 'true';
      process.env.SENTRY_DSN = 'https://test@sentry.io/123';
      process.env.SENTRY_ENVIRONMENT = 'production';

      const config = configuration();

      expect(config.NODE_ENV).toBe('production');
      expect(config.PORT).toBe(3000);
      expect(config.DATABASE_TYPE).toBe('postgres');
      expect(config.DATABASE_PATH).toBe('test.db');
      expect(config.TYPEORM_SYNCHRONIZE).toBe(false); // NODE_ENV is production
      expect(config.CORS_ORIGINS).toEqual([
        'http://example.com',
        'http://test.com',
      ]);
      expect(config.API_PREFIX).toBe('v1');
      expect(config.JWT_SECRET).toBe('test_secret');
      expect(config.LOG_LEVEL).toBe('debug');
      expect(config.AUTO_REPLY_ENABLED).toBe(true);
      expect(config.SENTRY_DSN).toBe('https://test@sentry.io/123');
      expect(config.SENTRY_ENVIRONMENT).toBe('production');

      // 恢复环境变量
      Object.assign(process.env, originalEnv);
    });

    it('should parse boolean values correctly', () => {
      const testCases = [
        { value: 'true', expected: true },
        { value: '1', expected: true },
        { value: 'yes', expected: true },
        { value: 'on', expected: true },
        { value: 'false', expected: false },
        { value: '0', expected: false },
        { value: 'no', expected: false },
        { value: 'off', expected: false },
        { value: '', expected: false },
        { value: undefined, expected: false },
      ];

      testCases.forEach(({ value, expected }) => {
        const originalEnv = { ...process.env };

        if (value !== undefined) {
          process.env.AUTO_REPLY_ENABLED = value;
        } else {
          delete process.env.AUTO_REPLY_ENABLED;
        }

        const config = configuration();
        expect(config.AUTO_REPLY_ENABLED).toBe(expected);

        Object.assign(process.env, originalEnv);
      });
    });

    it('should parse number values correctly', () => {
      const originalEnv = { ...process.env };

      process.env.PORT = '8080';
      process.env.THROTTLE_TTL = '30';
      process.env.THROTTLE_LIMIT = '50';
      process.env.AUTO_REPLY_DELAY_MS = '1000';
      process.env.SENTRY_TRACES_SAMPLE_RATE = '0.5';

      const config = configuration();

      expect(config.PORT).toBe(8080);
      expect(config.THROTTLE_TTL).toBe(30);
      expect(config.THROTTLE_LIMIT).toBe(50);
      expect(config.AUTO_REPLY_DELAY_MS).toBe(1000);
      expect(config.SENTRY_TRACES_SAMPLE_RATE).toBe(0.5);

      Object.assign(process.env, originalEnv);
    });
  });

  describe('validationSchema', () => {
    it('should validate correct configuration', () => {
      const validConfig = {
        NODE_ENV: 'development',
        PORT: 4000,
        DATABASE_TYPE: 'sqlite',
        DATABASE_PATH: 'chat_system.db',
        TYPEORM_SYNCHRONIZE: false,
        POSTGRES_HOST: 'localhost',
        POSTGRES_PORT: 5432,
        POSTGRES_USERNAME: 'postgres',
        POSTGRES_PASSWORD: 'test_password',
        POSTGRES_DATABASE: 'chat_system',
        POSTGRES_SSL: false,
        CORS_ORIGINS: 'http://localhost:3000',
        API_PREFIX: 'api',
        REQUEST_BODY_LIMIT: '10mb',
        JWT_SECRET: 'change_this_to_a_very_strong_secret_key_123',
        JWT_EXPIRES_IN: '7d',
        LOG_LEVEL: 'info',
        LOG_DIR: 'logs',
        AUTO_REPLY_ENABLED: false,
        AUTO_REPLY_DELAY_MS: 0,
        AUTO_REPLY_DEFAULT_TEXT: '您好，已收到您的消息，我们会尽快回复您。',
        THROTTLE_TTL: 60,
        THROTTLE_LIMIT: 100,
        HEALTH_MEMORY_THRESHOLD: 157286400,
        HEALTH_DISK_THRESHOLD: 0.9,
        HEALTH_DISK_PATH: process.cwd(),
        SENTRY_DSN: '',
        SENTRY_ENVIRONMENT: 'development',
        SENTRY_TRACES_SAMPLE_RATE: 0.1,
      };

      const { error } = validationSchema.validate(validConfig);
      expect(error).toBeUndefined();
    });

    it('should reject invalid NODE_ENV', () => {
      const invalidConfig = {
        NODE_ENV: 'invalid',
        JWT_SECRET: 'test',
      };

      const { error } = validationSchema.validate(invalidConfig);
      expect(error).toBeDefined();
      expect(error?.details[0].path).toEqual(['NODE_ENV']);
    });

    it('should reject invalid PORT', () => {
      const invalidConfig = {
        NODE_ENV: 'development',
        PORT: 99999, // 无效端口
        JWT_SECRET: 'test',
      };

      const { error } = validationSchema.validate(invalidConfig);
      expect(error).toBeDefined();
      expect(error?.details[0].path).toEqual(['PORT']);
    });

    it('should reject invalid DATABASE_TYPE', () => {
      const invalidConfig = {
        NODE_ENV: 'development',
        DATABASE_TYPE: 'invalid',
        JWT_SECRET: 'test',
      };

      const { error } = validationSchema.validate(invalidConfig);
      expect(error).toBeDefined();
      expect(error?.details[0].path).toEqual(['DATABASE_TYPE']);
    });

    it('should reject missing JWT_SECRET', () => {
      const invalidConfig = {
        NODE_ENV: 'development',
        // 缺少 JWT_SECRET
      };

      const { error } = validationSchema.validate(invalidConfig, {
        abortEarly: false,
      });
      expect(error).toBeDefined();
      expect(error?.details[0].path).toEqual(['JWT_SECRET']);
    });

    it('should reject JWT_SECRET that is too short', () => {
      const invalidConfig = {
        NODE_ENV: 'development',
        JWT_SECRET: 'short', // 太短
      };

      const { error } = validationSchema.validate(invalidConfig);
      expect(error).toBeDefined();
      expect(error?.details[0].path).toEqual(['JWT_SECRET']);
    });
  });
});
