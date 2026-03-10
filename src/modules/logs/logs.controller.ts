import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { LogsService } from './logs.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('logs')
@UseGuards(JwtAuthGuard, RolesGuard)
export class LogsController {
  constructor(private readonly logsService: LogsService) {}

  @Get('recent')
  @Roles('ADMIN', 'SUPER_ADMIN')
  async getRecentLogs(@Query('limit') limit: string) {
    const limitNum = parseInt(limit) || 100;
    return this.logsService.getRecentLogs(limitNum);
  }

  @Get('user-usage')
  @Roles('ADMIN', 'SUPER_ADMIN')
  async getUserUsageLogs(@Query('limit') limit: string) {
    const limitNum = parseInt(limit) || 100;
    return this.logsService.getLogsByCategory('USER_USAGE', limitNum);
  }

  @Get('operations')
  @Roles('ADMIN', 'SUPER_ADMIN')
  async getOperationLogs(@Query('limit') limit: string) {
    const limitNum = parseInt(limit) || 100;
    return this.logsService.getLogsByCategory('OPERATION', limitNum);
  }
}
