import { registerAs } from '@nestjs/config';

export interface RabbitMQConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  vhost: string;
  prefetchCount: number;
  reconnectDelay: number;
  maxRetries: number;
}

export default registerAs(
  'rabbitmq',
  (): RabbitMQConfig => ({
    host: process.env.RABBITMQ_HOST || 'localhost',
    port: parseInt(process.env.RABBITMQ_PORT || '5672', 10),
    username: process.env.RABBITMQ_USERNAME || 'guest',
    password: process.env.RABBITMQ_PASSWORD || 'guest',
    vhost: process.env.RABBITMQ_VHOST || '/',
    prefetchCount: parseInt(process.env.RABBITMQ_PREFETCH_COUNT || '10', 10),
    reconnectDelay: parseInt(
      process.env.RABBITMQ_RECONNECT_DELAY || '5000',
      10,
    ),
    maxRetries: parseInt(process.env.RABBITMQ_MAX_RETRIES || '3', 10),
  }),
);
