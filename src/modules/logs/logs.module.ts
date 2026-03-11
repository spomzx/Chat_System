import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LogsService } from './logs.service';
import { LogsController } from './logs.controller';
import { SystemLog } from './log.entity';
import { isFeatureEnabled } from '../../config/features.config';

const logsControllers = isFeatureEnabled('logs') ? [LogsController] : [];

@Module({
  imports: [TypeOrmModule.forFeature([SystemLog])],
  providers: [LogsService],
  controllers: logsControllers,
  exports: [LogsService],
})
export class LogsModule {}
