import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Analytics } from './analytics.entity';

type SourceKey =
  | 'direct'
  | 'tiktok'
  | 'facebook'
  | 'instagram'
  | 'google'
  | 'shopee'
  | 'lazada'
  | 'other';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Analytics) private analyticsRepository: Repository<Analytics>
  ) {}

  private pickSource(req: any): SourceKey {
    const u = (req.originalUrl || req.url || '').toString().toLowerCase();
    const ref = (req.headers?.referer || req.headers?.referrer || '').toString().toLowerCase();
    const q = req.query || {};

    const srcQ = (q.src || q.source || q.utm_source || '').toString().toLowerCase();

    const hint = `${srcQ} ${ref} ${u}`;

    if (hint.includes('tiktok')) return 'tiktok';
    if (hint.includes('facebook') || hint.includes('fb')) return 'facebook';
    if (hint.includes('instagram') || hint.includes('ig')) return 'instagram';
    if (hint.includes('google') || hint.includes('gclid')) return 'google';
    if (hint.includes('shopee')) return 'shopee';
    if (hint.includes('lazada')) return 'lazada';

    if (!ref) return 'direct';
    return 'other';
  }

  async track(req: any) {
    const ip =
      (req.headers?.['x-forwarded-for']?.toString().split(',')[0] || '').trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown_ip';

    const ua = (req.headers?.['user-agent'] || '').toString().slice(0, 200);
    const url = (req.originalUrl || req.url || '').toString();
    const source = this.pickSource(req);

    // 检查是否已经存在相同的访问记录（简单去重）
    const existing = await this.analyticsRepository.findOne({
      where: {
        ip,
        userAgent: ua,
        source
      }
    });

    if (!existing) {
      const analytics = this.analyticsRepository.create({
        source,
        ip,
        userAgent: ua,
        url
      });
      await this.analyticsRepository.save(analytics);
    }
  }

  async getToday() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const analytics = await this.analyticsRepository.createQueryBuilder('analytics')
      .where('analytics.createdAt >= :today', { today })
      .andWhere('analytics.createdAt < :tomorrow', { tomorrow })
      .getMany();

    const uniqueBySource: Record<SourceKey, number> = {
      direct: 0,
      tiktok: 0,
      facebook: 0,
      instagram: 0,
      google: 0,
      shopee: 0,
      lazada: 0,
      other: 0,
    };

    for (const record of analytics) {
      uniqueBySource[record.source as SourceKey] = (uniqueBySource[record.source as SourceKey] || 0) + 1;
    }

    const totalUnique = analytics.length;

    return {
      day: today.toISOString().slice(0, 10),
      totalUnique,
      uniqueBySource,
    };
  }

  // 用于测试的方法，模拟访问数据
  async mockVisits() {
    // 模拟10个不同的访问
    for (let i = 0; i < 10; i++) {
      const ip = `test_ip_${i}`;
      const ua = `test_ua_${i}`;
      const url = '/test';
      
      // 随机分配渠道
      const sources: SourceKey[] = ['direct', 'tiktok', 'facebook', 'instagram', 'google', 'shopee', 'lazada', 'other'];
      const randomSource = sources[Math.floor(Math.random() * sources.length)];

      const analytics = this.analyticsRepository.create({
        source: randomSource,
        ip,
        userAgent: ua,
        url
      });
      await this.analyticsRepository.save(analytics);
    }
  }

  // 用于测试的方法，模拟TikTok访问
  async mockTikTokVisits() {
    // 模拟5个TikTok访问
    for (let i = 0; i < 5; i++) {
      const ip = `tiktok_ip_${i}`;
      const ua = `tiktok_ua_${i}`;
      const url = '/test';

      const analytics = this.analyticsRepository.create({
        source: 'tiktok',
        ip,
        userAgent: ua,
        url
      });
      await this.analyticsRepository.save(analytics);
    }
  }
}
