import {
  Controller,
  Get,
  Param,
  Query,
} from '@nestjs/common';
import { OrderQueryService } from './order-query.service';
import { OrderSearchDto } from './dto/order-search.dto';

/**
 * v1.5 Order Query Controller
 *
 * AI-tool note:
 *   GET /api/v1/orders/search?query=<term>  →  answer "where is my order" queries
 *   GET /api/v1/orders/:id                  →  fetch full order detail
 *   GET /api/v1/orders/:id/shipment         →  fetch shipment / tracking info
 *
 * Auth: endpoints are intentionally public-read for internal CS tools.
 * For production, add @UseGuards(JwtAuthGuard) and restrict by role.
 */
@Controller({ path: 'orders', version: '1' })
export class OrderQueryController {
  constructor(private readonly orderQueryService: OrderQueryService) {}

  /**
   * GET /api/v1/orders/search?query=TK10001
   * GET /api/v1/orders/search?customerEmail=john@example.com
   *
   * Matches against orderNumber, customerEmail, customerPhone.
   * Supports optional limit (default 20) and page (default 1).
   */
  @Get('search')
  async search(@Query() dto: OrderSearchDto) {
    return this.orderQueryService.searchOrders(dto);
  }

  /**
   * GET /api/v1/orders/:id
   *
   * Returns { order, items, shipments, refunds }.
   */
  @Get(':id')
  async getDetail(@Param('id') id: string) {
    return this.orderQueryService.getOrderDetail(id);
  }

  /**
   * GET /api/v1/orders/:id/shipment
   *
   * Returns the latest shipment record for this order.
   * Returns 404 if order does not exist; returns null body if no shipment.
   */
  @Get(':id/shipment')
  async getShipment(@Param('id') id: string) {
    const result = await this.orderQueryService.getShipment(id);
    if (result === null) {
      return { message: 'No shipment found for this order' };
    }
    return result;
  }
}
