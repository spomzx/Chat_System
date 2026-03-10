import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  DataExportService,
  ExportDataset,
  ExportFormat,
} from './data-export.service';
import type { Response } from 'express';

@Controller('api/export')
@UseGuards(JwtAuthGuard)
export class DataExportController {
  constructor(private readonly dataExportService: DataExportService) {}

  private assertAdminOrSuperAdmin(req: any): void {
    const role = String(req?.user?.role || '').toUpperCase();
    const isAdmin = Boolean(req?.user?.isAdmin);
    const isSuperAdmin = Boolean(req?.user?.isSuperAdmin);
    const allowed =
      isAdmin || isSuperAdmin || role === 'ADMIN' || role === 'SUPER_ADMIN';
    if (!allowed) {
      throw new ForbiddenException('Admin or super admin access required');
    }
  }

  @Get()
  async exportData(
    @Req() req: any,
    @Res() res: Response,
    @Query('dataset') datasetRaw?: string,
    @Query('format') formatRaw?: string,
    @Query('limit') limit?: string,
  ) {
    this.assertAdminOrSuperAdmin(req);

    const dataset = String(datasetRaw || '')
      .trim()
      .toLowerCase() as ExportDataset;
    const format = (String(formatRaw || 'csv')
      .trim()
      .toLowerCase() || 'csv') as ExportFormat;
    const supportedDatasets = this.dataExportService.getSupportedDatasets();

    if (!supportedDatasets.includes(dataset)) {
      throw new BadRequestException(
        `dataset 无效，支持: ${supportedDatasets.join(', ')}`,
      );
    }
    if (!['csv', 'json'].includes(format)) {
      throw new BadRequestException('format 仅支持 csv 或 json');
    }

    const result = await this.dataExportService.exportDataset(
      dataset,
      format,
      limit,
    );

    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.fileName}"`,
    );
    res.setHeader('X-Export-Row-Count', String(result.rowCount));
    return res.status(200).send(result.content);
  }
}
