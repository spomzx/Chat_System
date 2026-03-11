import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { DataSourceOptions } from 'typeorm';

type SupportedDatabaseType = 'sqlite' | 'postgres';

const TRUE_VALUES = new Set(['1', 'true', 'yes', 'on']);

function normalizeString(value: string | undefined): string {
  return String(value || '').trim();
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  const normalized = normalizeString(value).toLowerCase();
  if (!normalized) return fallback;
  return TRUE_VALUES.has(normalized);
}

function parseNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function resolveDatabaseType(
  nodeEnv: string | undefined,
  configuredDatabaseType: string | undefined,
): SupportedDatabaseType {
  const configured = normalizeString(configuredDatabaseType).toLowerCase();
  if (configured === 'sqlite' || configured === 'postgres') {
    return configured;
  }

  return normalizeString(nodeEnv).toLowerCase() === 'production'
    ? 'postgres'
    : 'sqlite';
}

function getPostgresSslOption(getValue: (key: string) => string | undefined):
  | false
  | { rejectUnauthorized: boolean } {
  const sslEnabled = parseBoolean(getValue('POSTGRES_SSL'), false);
  if (!sslEnabled) return false;

  const rejectUnauthorized = parseBoolean(
    getValue('POSTGRES_SSL_REJECT_UNAUTHORIZED'),
    true,
  );

  return { rejectUnauthorized };
}

function buildBaseDatabaseOptions(
  getValue: (key: string) => string | undefined,
): DataSourceOptions {
  const nodeEnv = getValue('NODE_ENV');
  const databaseType = resolveDatabaseType(nodeEnv, getValue('DATABASE_TYPE'));
  const isProduction = normalizeString(nodeEnv).toLowerCase() === 'production';
  const synchronize = parseBoolean(getValue('TYPEORM_SYNCHRONIZE'), false);
  const logging = parseBoolean(getValue('TYPEORM_LOGGING'), !isProduction);

  if (databaseType === 'postgres') {
    return {
      type: 'postgres',
      host: normalizeString(getValue('POSTGRES_HOST')) || 'localhost',
      port: parseNumber(getValue('POSTGRES_PORT'), 5432),
      username: normalizeString(getValue('POSTGRES_USERNAME')) || 'postgres',
      password: getValue('POSTGRES_PASSWORD') || '',
      database: normalizeString(getValue('POSTGRES_DATABASE')) || 'chat_system',
      synchronize,
      logging,
      migrationsTableName: 'typeorm_migrations',
      ssl: getPostgresSslOption(getValue),
      extra: {
        min: parseNumber(getValue('POSTGRES_POOL_MIN'), 2),
        max: parseNumber(getValue('POSTGRES_POOL_MAX'), 20),
        connectionTimeoutMillis: parseNumber(
          getValue('POSTGRES_CONNECTION_TIMEOUT_MS'),
          5000,
        ),
        idleTimeoutMillis: parseNumber(
          getValue('POSTGRES_IDLE_TIMEOUT_MS'),
          30000,
        ),
      },
    } as DataSourceOptions;
  }

  return {
    type: 'sqlite',
    database: normalizeString(getValue('DATABASE_PATH')) || 'chat_system.db',
    synchronize,
    logging,
    migrationsTableName: 'typeorm_migrations',
    enableWAL: parseBoolean(getValue('SQLITE_ENABLE_WAL'), true),
    busyErrorRetry: parseNumber(getValue('SQLITE_BUSY_ERROR_RETRY'), 50),
    busyTimeout: parseNumber(getValue('SQLITE_BUSY_TIMEOUT_MS'), 3000),
  } as DataSourceOptions;
}

export function createRuntimeDatabaseOptions(
  configService: ConfigService,
): TypeOrmModuleOptions {
  const getValue = (key: string) => {
    const value = configService.get<string | number | boolean>(key);
    return value === undefined || value === null ? undefined : String(value);
  };

  return {
    ...buildBaseDatabaseOptions(getValue),
    autoLoadEntities: true,
  } as TypeOrmModuleOptions;
}

export function createCliDataSourceOptions(
  env: NodeJS.ProcessEnv = process.env,
): DataSourceOptions {
  const getValue = (key: string) => env[key];
  const baseOptions = buildBaseDatabaseOptions(getValue);

  return {
    ...baseOptions,
    entities: ['src/**/*.entity.ts'],
    migrations: ['src/migrations/*.ts'],
  } as DataSourceOptions;
}

export function resolveConfiguredDatabaseType(
  env: NodeJS.ProcessEnv = process.env,
): SupportedDatabaseType {
  return resolveDatabaseType(env.NODE_ENV, env.DATABASE_TYPE);
}
