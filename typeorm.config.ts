import { DataSource, DataSourceOptions } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { config } from 'dotenv';

config();

const configService = new ConfigService();

const getDatabaseConfig = (): DataSourceOptions => {
  const databaseType = configService.get<string>('DATABASE_TYPE', 'sqlite');

  if (databaseType === 'postgres') {
    return {
      type: 'postgres',
      host: configService.get<string>('POSTGRES_HOST', 'localhost'),
      port: configService.get<number>('POSTGRES_PORT', 5432),
      username: configService.get<string>('POSTGRES_USERNAME', 'postgres'),
      password: configService.get<string>('POSTGRES_PASSWORD', ''),
      database: configService.get<string>('POSTGRES_DATABASE', 'chat_system'),
      entities: ['src/**/*.entity.ts'],
      migrations: ['src/migrations/*.ts'],
      migrationsTableName: 'typeorm_migrations',
      synchronize: false,
      logging: configService.get('NODE_ENV') !== 'production',
      ssl: configService.get<boolean>('POSTGRES_SSL', false),
    };
  } else {
    // SQLite
    return {
      type: 'sqlite',
      database: configService.get<string>('DATABASE_PATH', 'chat_system.db'),
      entities: ['src/**/*.entity.ts'],
      migrations: ['src/migrations/*.ts'],
      migrationsTableName: 'typeorm_migrations',
      synchronize: false,
      logging: configService.get('NODE_ENV') !== 'production',
      enableWAL: true,
      busyErrorRetry: 50,
      busyTimeout: 3000,
    };
  }
};

export const dataSourceOptions: DataSourceOptions = getDatabaseConfig();

const AppDataSource = new DataSource(dataSourceOptions);

export default AppDataSource;