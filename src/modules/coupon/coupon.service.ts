import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Coupon } from './coupon.entity';

@Injectable()
export class CouponService {
  constructor(
    @InjectRepository(Coupon)
    private couponRepository: Repository<Coupon>,
  ) {}

  async createCoupon(couponData: Partial<Coupon>): Promise<Coupon> {
    const coupon = this.couponRepository.create(couponData);
    return await this.couponRepository.save(coupon);
  }

  async getCoupons(storeId: string): Promise<Coupon[]> {
    return await this.couponRepository.find({ where: { storeId } });
  }

  async getCouponById(id: string): Promise<Coupon | null> {
    return await this.couponRepository.findOne({ where: { id } });
  }

  async getCouponByCode(code: string): Promise<Coupon | null> {
    return await this.couponRepository.findOne({ where: { code, status: 'active' } });
  }

  async updateCouponStatus(id: string, status: string): Promise<Coupon | null> {
    const coupon = await this.couponRepository.findOne({ where: { id } });
    if (coupon) {
      coupon.status = status;
      return await this.couponRepository.save(coupon);
    }
    return null;
  }

  async updateCouponUsage(id: string): Promise<Coupon | null> {
    const coupon = await this.couponRepository.findOne({ where: { id } });
    if (coupon && coupon.usedCount < coupon.usageLimit) {
      coupon.usedCount += 1;
      if (coupon.usedCount >= coupon.usageLimit) {
        coupon.status = 'expired';
      }
      return await this.couponRepository.save(coupon);
    }
    return null;
  }

  async deleteCoupon(id: string): Promise<boolean> {
    const result = await this.couponRepository.delete(id);
    return (result.affected || 0) > 0;
  }
}
