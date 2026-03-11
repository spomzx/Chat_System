import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ServeStaticModule } from '@nestjs/serve-static';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import { AppConfigModule } from './config/config.module';
import { ConfigService } from '@nestjs/config';
import { createRuntimeDatabaseOptions } from './config/database.config';
import { ThrottlerModule } from './modules/throttler/throttler.module';
import { CacheModule } from './modules/cache/cache.module';
import { SentryModule } from './common/sentry/sentry.module';
import { QueueModule } from './infra/mq/queue.module';
import { CORE_MODULES, getEnabledOptionalModules } from './app.features';

const ENABLED_OPTIONAL_MODULES = getEnabledOptionalModules();

@Module({
  imports: [
    // Configuration
    AppConfigModule,

    // Security modules
    ThrottlerModule,

    // Monitoring module
    SentryModule,

    // Cache module
    CacheModule,

    // Queue infrastructure
    QueueModule,

    // Core modules
    EventEmitterModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [AppConfigModule],
      useFactory: (configService: ConfigService) =>
        createRuntimeDatabaseOptions(configService),
      inject: [ConfigService],
    }),

    ServeStaticModule.forRoot({
      // Use workspace root to avoid resolving to dist/public when running compiled output.
      rootPath: join(process.cwd(), 'public'),
      exclude: [
        '/conversation',
        '/message',
        '/webhook',
        '/stats',
        '/events',
        '/agent',
        '/logs',
        '/translation/*path',
      ],
    }),
    // Core + optional feature modules
    ...CORE_MODULES,
    ...ENABLED_OPTIONAL_MODULES,
  ],
})
export class AppModule {}
