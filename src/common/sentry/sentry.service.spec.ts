import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { SentryService } from './sentry.service';
import { Configuration } from '../../config/configuration';

describe('SentryService', () => {
  let service: SentryService;
  let configService: ConfigService<Configuration>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SentryService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: unknown) => {
              const config: Record<string, unknown> = {
                SENTRY_DSN: '',
                SENTRY_ENVIRONMENT: 'test',
                SENTRY_TRACES_SAMPLE_RATE: 0.1,
              };
              return config[key] ?? defaultValue;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<SentryService>(SentryService);
    configService = module.get<ConfigService<Configuration>>(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should not initialize Sentry when DSN is empty', () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    service.onModuleInit();
    expect(consoleSpy).toHaveBeenCalledWith(
      'Sentry DSN not configured, skipping Sentry initialization',
    );
    consoleSpy.mockRestore();
  });

  it('should capture exception when Sentry is not initialized', () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
    const error = new Error('Test error');
    service.captureException(error);
    expect(consoleSpy).toHaveBeenCalledWith(
      'Sentry not initialized, error:',
      error,
    );
    consoleSpy.mockRestore();
  });

  it('should capture message when Sentry is not initialized', () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    service.captureMessage('Test message');
    expect(consoleSpy).toHaveBeenCalledWith(
      'Sentry not initialized, message: Test message',
    );
    consoleSpy.mockRestore();
  });

  describe('with DSN configured', () => {
    beforeEach(() => {
      jest.spyOn(configService, 'get').mockImplementation((key: string) => {
        if (key === 'SENTRY_DSN') return 'https://test@sentry.io/123';
        if (key === 'SENTRY_ENVIRONMENT') return 'test';
        if (key === 'SENTRY_TRACES_SAMPLE_RATE') return 0.1;
        return undefined;
      });
    });

    it('should initialize Sentry when DSN is provided', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      service.onModuleInit();
      expect(consoleSpy).toHaveBeenCalledWith(
        'Sentry initialized for environment: test',
      );
      consoleSpy.mockRestore();
    });
  });

  describe('module lifecycle', () => {
    it('should handle onModuleDestroy gracefully when Sentry not initialized', () => {
      expect(() => service.onModuleDestroy()).not.toThrow();
    });
  });
});
