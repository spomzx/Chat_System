import { DynamicModule, Type } from '@nestjs/common';
import { AuthModule } from './modules/auth/auth.module';
import { UserModule } from './modules/user/user.module';
import { ChannelModule } from './modules/channel/channel.module';
import { WebhookModule } from './modules/webhook/webhook.module';
import { HealthModule } from './modules/health/health.module';
import { EventsModule } from './modules/events/events.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { LogsModule } from './modules/logs/logs.module';
import { RabbitMQFeatureModule } from './modules/rabbitmq/rabbitmq-feature.module';
import { ProductKnowledgeModule } from './modules/product-knowledge/product-knowledge.module';
import { AgentModule } from './modules/agent/agent.module';
import { OrderModule } from './modules/order/order.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { DataExportModule } from './modules/data-export/data-export.module';
import { FeatureFlags, resolveFeatureFlags } from './config/features.config';
import { ChatDomainModule } from './modules/chat-domain/chat-domain.module';
import { AiModule } from './ai/ai.module';
import { AiRouterModule } from './modules/ai-router/ai-router.module';
import { AiFeedbackModule } from './modules/ai-feedback/ai-feedback.module';
import { SafetyModule } from './modules/safety/safety.module';

export type AppFeatureModule = Type<unknown> | DynamicModule;

// Core modules are always loaded for MVP runtime.
export const CORE_MODULES: AppFeatureModule[] = [
  AuthModule,
  UserModule,
  ChannelModule,
  WebhookModule,
  ChatDomainModule,
  AiModule,
  AiRouterModule,
  AiFeedbackModule,
  SafetyModule,
  HealthModule,
  EventsModule,
  // Runtime support services (analytics/logging services) stay available.
  AnalyticsModule,
  LogsModule,
  ProductKnowledgeModule,
];

export const OPTIONAL_MODULES: Record<
  Exclude<keyof FeatureFlags, 'analytics' | 'logs'>,
  AppFeatureModule
> = {
  agent: AgentModule,
  order: OrderModule,
  dashboard: DashboardModule,
  dataExport: DataExportModule,
  mq: RabbitMQFeatureModule,
};

export function getEnabledOptionalModules(): AppFeatureModule[] {
  const features = resolveFeatureFlags();

  return (Object.keys(OPTIONAL_MODULES) as Array<keyof typeof OPTIONAL_MODULES>)
    .filter((key) => features[key])
    .map((key) => OPTIONAL_MODULES[key]);
}
