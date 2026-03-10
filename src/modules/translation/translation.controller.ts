import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { TranslationService } from './translation.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('translation')
export class TranslationController {
  constructor(private readonly translationService: TranslationService) {}

  private isPublicMetricsEnabled(): boolean {
    return (
      (process.env.TRANSLATION_METRICS_PUBLIC || '').trim().toLowerCase() ===
      'true'
    );
  }

  @Get('translate')
  @UseGuards(JwtAuthGuard)
  async translate(
    @Query('text') text: string,
    @Query('target') target: string,
    @Query('source') source?: string,
    @Query('provider') provider?: string,
  ): Promise<{ translatedText: string }> {
    const translatedText = await this.translationService.translate(
      text,
      target,
      source || 'auto',
      provider || '',
    );
    return { translatedText };
  }

  @Get('metrics')
  getMetrics(
    @Query('token') token?: string,
    @Headers('x-metrics-token') headerToken?: string,
  ): Record<string, unknown> {
    const metricsToken = (process.env.TRANSLATION_METRICS_TOKEN || '').trim();
    if (metricsToken) {
      const providedToken = (headerToken || token || '').trim();
      if (!providedToken || providedToken !== metricsToken) {
        throw new UnauthorizedException('Invalid metrics token');
      }
    }

    return this.translationService.getMetricsSnapshot();
  }

  @Get('metrics/public')
  getPublicMetrics(): Record<string, unknown> {
    if (!this.isPublicMetricsEnabled()) {
      throw new ForbiddenException('Public metrics is disabled');
    }

    return this.translationService.getRedactedMetricsSnapshot();
  }
}
