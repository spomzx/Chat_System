import { DataSource, DataSourceOptions } from 'typeorm';
import { config } from 'dotenv';
import { createCliDataSourceOptions } from './src/config/database.config';

config();

export const dataSourceOptions: DataSourceOptions = createCliDataSourceOptions();

const AppDataSource = new DataSource(dataSourceOptions);

export default AppDataSource;