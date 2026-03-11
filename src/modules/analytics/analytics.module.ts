import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { EntitiesModule } from '../entities/entities.module';
import { isFeatureEnabled } from '../../config/features.config';

const analyticsControllers = isFeatureEnabled('analytics')
  ? [AnalyticsController]
  : [];

@Module({
  imports: [EntitiesModule],
  controllers: analyticsControllers,
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
