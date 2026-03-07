import { Controller, Get, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('stats')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  private assertAdmin(req: any): void {
    const user = req?.user as { isAdmin?: boolean } | undefined;
    if (!user?.isAdmin) {
      throw new ForbiddenException('Admin access required');
    }
  }

  @Get('today')
  today() {
    return this.analytics.getToday();
  }

  @Get('mock')
  mock(@Req() req: any) {
    this.assertAdmin(req);
    this.analytics.mockVisits();
    return { message: '模拟访问数据已生成' };
  }

  @Get('mock/tiktok')
  mockTikTok(@Req() req: any) {
    this.assertAdmin(req);
    this.analytics.mockTikTokVisits();
    return { message: '模拟TikTok访问数据已生成' };
  }
}
