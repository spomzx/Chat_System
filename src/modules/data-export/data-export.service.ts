import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from '../order/order.entity';
import { Conversation } from '../conversation/conversation.entity';
import { Message } from '../message/message.entity';
import { Coupon } from '../coupon/coupon.entity';
import { Analytics } from '../analytics/analytics.entity';
import { SystemLog } from '../logs/log.entity';
import { User } from '../user/user.entity';

export type ExportDataset =
  | 'orders'
  | 'conversations'
  | 'messages'
  | 'coupons'
  | 'analytics'
  | 'logs'
  | 'users';
export type ExportFormat = 'csv' | 'json';

@Injectable()
export class DataExportService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(Coupon)
    private readonly couponRepository: Repository<Coupon>,
    @InjectRepository(Analytics)
    private readonly analyticsRepository: Repository<Analytics>,
    @InjectRepository(SystemLog)
    private readonly logRepository: Repository<SystemLog>,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  getSupportedDatasets(): ExportDataset[] {
    return [
      'orders',
      'conversations',
      'messages',
      'coupons',
      'analytics',
      'logs',
      'users',
    ];
  }

  private normalizeLimit(limitRaw?: string): number {
    const parsed = Number(limitRaw);
    if (!Number.isFinite(parsed) || parsed <= 0) return 5000;
    return Math.min(Math.floor(parsed), 50000);
  }

  private stringifyCell(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }
    return String(value);
  }

  private escapeCsv(value: string): string {
    const escaped = value.replaceAll('"', '""');
    return `"${escaped}"`;
  }

  private toCsv(rows: Array<Record<string, unknown>>): string {
    if (!rows.length) return 'id\n';

    const keys = Array.from(
      rows.reduce((set, row) => {
        Object.keys(row || {}).forEach((key) => set.add(key));
        return set;
      }, new Set<string>()),
    );

    const header = keys.map((key) => this.escapeCsv(key)).join(',');
    const body = rows.map((row) => {
      return keys
        .map((key) => this.escapeCsv(this.stringifyCell((row || {})[key])))
        .join(',');
    });

    return [header, ...body].join('\n');
  }

  private sanitizeRows(
    dataset: ExportDataset,
    rows: any[],
  ): Array<Record<string, unknown>> {
    if (dataset !== 'users') return rows;
    return rows.map((row) => {
      const { password, ...safe } = row || {};
      return safe;
    });
  }

  private async readDataset(
    dataset: ExportDataset,
    limit: number,
  ): Promise<Array<Record<string, unknown>>> {
    if (dataset === 'orders') {
      return this.orderRepository.find({
        order: { updatedAt: 'DESC' },
        take: limit,
      }) as any;
    }
    if (dataset === 'conversations') {
      return this.conversationRepository.find({
        order: { updatedAt: 'DESC' },
        take: limit,
      }) as any;
    }
    if (dataset === 'messages') {
      return this.messageRepository.find({
        order: { createdAt: 'DESC' },
        take: limit,
      }) as any;
    }
    if (dataset === 'coupons') {
      return this.couponRepository.find({
        order: { updatedAt: 'DESC' },
        take: limit,
      }) as any;
    }
    if (dataset === 'analytics') {
      return this.analyticsRepository.find({
        order: { createdAt: 'DESC' },
        take: limit,
      }) as any;
    }
    if (dataset === 'logs') {
      return this.logRepository.find({
        order: { createdAt: 'DESC' },
        take: limit,
      }) as any;
    }
    return this.userRepository.find({
      order: { id: 'ASC' },
      take: limit,
    }) as any;
  }

  async exportDataset(
    dataset: ExportDataset,
    format: ExportFormat,
    limitRaw?: string,
  ): Promise<{
    content: string;
    fileName: string;
    contentType: string;
    rowCount: number;
  }> {
    const limit = this.normalizeLimit(limitRaw);
    const rawRows = await this.readDataset(dataset, limit);
    const rows = this.sanitizeRows(dataset, rawRows || []);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

    if (format === 'json') {
      return {
        content: JSON.stringify(
          { dataset, rowCount: rows.length, rows },
          null,
          2,
        ),
        fileName: `${dataset}-${timestamp}.json`,
        contentType: 'application/json; charset=utf-8',
        rowCount: rows.length,
      };
    }

    return {
      content: this.toCsv(rows),
      fileName: `${dataset}-${timestamp}.csv`,
      contentType: 'text/csv; charset=utf-8',
      rowCount: rows.length,
    };
  }
}
