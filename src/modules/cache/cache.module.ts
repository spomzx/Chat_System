import { Module, Global } from '@nestjs/common';
import { CacheModule as NestCacheModule } from '@nestjs/cache-manager';

@Global()
@Module({
  imports: [
    NestCacheModule.register({
      ttl: 300, // 5分钟默认缓存时间
      max: 100, // 最大缓存项数
    }),
  ],
  exports: [NestCacheModule],
})
export class CacheModule {}
