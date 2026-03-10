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
import { CouponService } from './coupon.service';
import { Coupon } from './coupon.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('api/coupons')
@UseGuards(JwtAuthGuard)
export class CouponController {
  constructor(private couponService: CouponService) {}

  private assertAdmin(req: any): void {
    const user = req?.user as { isAdmin?: boolean } | undefined;
    if (!user?.isAdmin) {
      throw new ForbiddenException('Admin access required');
    }
  }

  @Post()
  async createCoupon(
    @Req() req: any,
    @Body() couponData: Partial<Coupon>,
  ): Promise<Coupon> {
    this.assertAdmin(req);
    return await this.couponService.createCoupon(couponData);
  }

  @Get()
  async getCoupons(@Query('storeId') storeId: string): Promise<Coupon[]> {
    return await this.couponService.getCoupons(storeId);
  }

  @Get(':id')
  async getCouponById(@Param('id') id: string): Promise<Coupon | null> {
    return await this.couponService.getCouponById(id);
  }

  @Get('code/:code')
  async getCouponByCode(@Param('code') code: string): Promise<Coupon | null> {
    return await this.couponService.getCouponByCode(code);
  }

  @Put(':id/status')
  async updateCouponStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body('status') status: string,
  ): Promise<Coupon | null> {
    this.assertAdmin(req);
    return await this.couponService.updateCouponStatus(id, status);
  }

  @Put(':id/usage')
  async updateCouponUsage(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<Coupon | null> {
    this.assertAdmin(req);
    return await this.couponService.updateCouponUsage(id);
  }

  @Delete(':id')
  async deleteCoupon(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<{ success: boolean }> {
    this.assertAdmin(req);
    const result = await this.couponService.deleteCoupon(id);
    return { success: result };
  }
}
