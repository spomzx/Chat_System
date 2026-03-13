import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { OrderService } from './order.service';
import { Order } from './order.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller({ path: 'orders', version: '1' })
@UseGuards(JwtAuthGuard)
export class OrderController {
  constructor(private orderService: OrderService) {}

  private assertAdmin(req: any): void {
    const user = req?.user as { isAdmin?: boolean } | undefined;
    if (!user?.isAdmin) {
      throw new ForbiddenException('Admin access required');
    }
  }

  @Post()
  async createOrder(
    @Req() req: any,
    @Body() orderData: Partial<Order>,
  ): Promise<Order> {
    this.assertAdmin(req);
    return await this.orderService.createOrder(orderData);
  }

  @Get()
  async getOrders(
    @Query('storeId') storeId: string,
    @Query('status') status?: string,
    @Query('orderStatus') orderStatus?: string,
    @Query('keyword') keyword?: string,
    @Query('minAmount') minAmountRaw?: string,
    @Query('maxAmount') maxAmountRaw?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limitRaw?: string,
  ): Promise<Order[]> {
    const minAmount =
      minAmountRaw !== undefined ? Number(minAmountRaw) : undefined;
    const maxAmount =
      maxAmountRaw !== undefined ? Number(maxAmountRaw) : undefined;
    const limit = limitRaw !== undefined ? Number(limitRaw) : undefined;

    return await this.orderService.getOrders({
      storeId,
      status,
      orderStatus,
      keyword,
      minAmount,
      maxAmount,
      startDate,
      endDate,
      limit,
    });
  }

  @Get('legacy/:id')
  async getOrderById(@Param('id') id: string): Promise<Order | null> {
    return await this.orderService.getOrderById(id);
  }

  @Put(':id/status')
  async updateOrderStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body('status') status: string,
  ): Promise<Order | null> {
    this.assertAdmin(req);
    return await this.orderService.updateOrderStatus(id, status);
  }

  @Delete(':id')
  async deleteOrder(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<{ success: boolean }> {
    this.assertAdmin(req);
    const result = await this.orderService.deleteOrder(id);
    return { success: result };
  }
}
