import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  TypeOrmHealthIndicator,
  MemoryHealthIndicator,
  DiskHealthIndicator,
} from '@nestjs/terminus';
import { ConfigService } from '@nestjs/config';
import { Configuration } from '../../config/configuration';

@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private db: TypeOrmHealthIndicator,
    private memory: MemoryHealthIndicator,
    private disk: DiskHealthIndicator,
    private configService: ConfigService<Configuration>,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    const memoryThreshold = this.configService.get<number>(
      'HEALTH_MEMORY_THRESHOLD',
      150 * 1024 * 1024,
    ); // 150MB
    const diskThreshold = this.configService.get<number>(
      'HEALTH_DISK_THRESHOLD',
      0.9,
    ); // 90%使用率
    const diskPath = this.configService.get<string>(
      'HEALTH_DISK_PATH',
      process.cwd(),
    );

    return this.health.check([
      () => this.db.pingCheck('database', { timeout: 3000 }),
      () => this.memory.checkHeap('memory_heap', memoryThreshold),
      () => this.memory.checkRSS('memory_rss', memoryThreshold),
      () =>
        this.disk.checkStorage('disk', {
          thresholdPercent: diskThreshold,
          path: diskPath,
        }),
    ]);
  }

  @Get('liveness')
  liveness() {
    return { status: 'UP', timestamp: new Date().toISOString() };
  }

  @Get('readiness')
  @HealthCheck()
  readiness() {
    return this.health.check([
      () => this.db.pingCheck('database', { timeout: 3000 }),
    ]);
  }
}
