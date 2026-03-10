import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemLog } from './log.entity';

@Injectable()
export class LogsService {
  constructor(
    @InjectRepository(SystemLog)
    private readonly logRepository: Repository<SystemLog>,
  ) {}

  async logHttpRequest(req: any, res: any, durationMs: number): Promise<void> {
    try {
      const log = new SystemLog();
      log.id = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      log.method = req.method;
      log.path = req.originalUrl || req.url;
      log.statusCode = res.statusCode;
      log.durationMs = durationMs;
      log.ip = req.ip || req.connection?.remoteAddress;
      log.userAgent = req.headers['user-agent'];
      log.createdAt = new Date();
      log.category = 'HTTP_REQUEST';

      // 从请求中提取用户信息
      if (req.user) {
        log.username = req.user.username;
        log.role = req.user.role;
      }

      await this.logRepository.save(log);
    } catch (error) {
      console.error('Failed to log HTTP request:', error);
    }
  }

  async logUserAction(
    username: string,
    role: string,
    action: string,
    step: string,
    detail?: any,
    conversationId?: string,
  ): Promise<void> {
    try {
      const log = new SystemLog();
      log.id = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      log.username = username;
      log.role = role;
      log.action = action;
      log.step = step;
      log.detail = typeof detail === 'string' ? detail : JSON.stringify(detail);
      log.conversationId = conversationId;
      log.createdAt = new Date();
      log.category = 'USER_USAGE';
      log.actorType = 'USER';

      await this.logRepository.save(log);
    } catch (error) {
      console.error('Failed to log user action:', error);
    }
  }

  async logUserUsageStep(data: {
    actorType: string;
    action: string;
    step: string;
    conversationId?: string;
    flowId?: string;
    path?: string;
    method?: string;
    message?: string;
    detail?: any;
    username?: string;
    role?: string;
  }): Promise<void> {
    try {
      const log = new SystemLog();
      log.id = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      log.actorType = data.actorType;
      log.action = data.action;
      log.step = data.step;
      log.conversationId = data.conversationId;
      log.flowId = data.flowId;
      log.path = data.path;
      log.method = data.method;
      log.message = data.message;
      log.detail =
        typeof data.detail === 'string'
          ? data.detail
          : JSON.stringify(data.detail);
      log.username = data.username;
      log.role = data.role;
      log.createdAt = new Date();
      log.category = 'USER_USAGE';

      await this.logRepository.save(log);
    } catch (error) {
      console.error('Failed to log user usage step:', error);
    }
  }

  async logSystemOperation(
    action: string,
    message: string,
    detail?: any,
  ): Promise<void> {
    try {
      const log = new SystemLog();
      log.id = `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      log.action = action;
      log.message = message;
      log.detail = typeof detail === 'string' ? detail : JSON.stringify(detail);
      log.createdAt = new Date();
      log.category = 'OPERATION';
      log.actorType = 'SYSTEM';

      await this.logRepository.save(log);
    } catch (error) {
      console.error('Failed to log system operation:', error);
    }
  }

  async getRecentLogs(limit: number = 100): Promise<SystemLog[]> {
    return this.logRepository.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async getLogsByCategory(
    category: string,
    limit: number = 100,
  ): Promise<SystemLog[]> {
    return this.logRepository.find({
      where: { category },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }
}
