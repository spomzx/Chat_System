import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Sentry from '@sentry/node';
import { nodeProfilingIntegration } from '@sentry/profiling-node';
import { httpIntegration, expressIntegration } from '@sentry/node';
import { Configuration } from '../../config/configuration';

@Injectable()
export class SentryService implements OnModuleInit, OnModuleDestroy {
  constructor(private configService: ConfigService<Configuration>) {}

  onModuleInit() {
    const dsn = this.configService.get<string>('SENTRY_DSN', '');
    const environment = this.configService.get<string>(
      'SENTRY_ENVIRONMENT',
      'development',
    );
    const tracesSampleRate = this.configService.get<number>(
      'SENTRY_TRACES_SAMPLE_RATE',
      0.1,
    );

    if (!dsn) {
      console.log('Sentry DSN not configured, skipping Sentry initialization');
      return;
    }

    try {
      Sentry.init({
        dsn,
        environment,
        integrations: [
          nodeProfilingIntegration(),
          httpIntegration(),
          expressIntegration(),
        ],
        tracesSampleRate,
        profilesSampleRate: tracesSampleRate,
        debug: environment === 'development',
        beforeSend(event: any) {
          // Filter out health check noise
          if (event.request?.url?.includes('/health')) {
            return null;
          }
          return event;
        },
      } as any);

      console.log(`Sentry initialized for environment: ${environment}`);
    } catch (error) {
      console.error('Failed to initialize Sentry:', error);
    }
  }

  async onModuleDestroy() {
    if (Sentry.isInitialized()) {
      try {
        await Sentry.close(2000);
        console.log('Sentry closed');
      } catch (error) {
        console.error('Error closing Sentry:', error);
      }
    }
  }

  captureException(error: Error, context?: Record<string, unknown>) {
    if (!Sentry.isInitialized()) {
      console.error('Sentry not initialized, error:', error);
      return;
    }

    Sentry.withScope((scope) => {
      if (context) {
        scope.setExtras(context);
      }
      Sentry.captureException(error);
    });
  }

  captureMessage(
    message: string,
    level: Sentry.SeverityLevel = 'info',
    context?: Record<string, unknown>,
  ) {
    if (!Sentry.isInitialized()) {
      console.log(`Sentry not initialized, message: ${message}`);
      return;
    }

    Sentry.withScope((scope) => {
      if (context) {
        scope.setExtras(context);
      }
      Sentry.captureMessage(message, level);
    });
  }

  setUser(user: { id?: string | number; username?: string; email?: string }) {
    if (!Sentry.isInitialized()) {
      return;
    }

    Sentry.setUser({
      id: user.id?.toString(),
      username: user.username,
      email: user.email,
    });
  }

  clearUser() {
    if (!Sentry.isInitialized()) {
      return;
    }

    Sentry.setUser(null);
  }
}
