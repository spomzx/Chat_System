import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

// Legacy entity (kept for backward compatibility)
import { Order } from './order.entity';
import { OrderService } from './order.service';
import { OrderController } from './order.controller';

// v1.5 entities
import { OrderEntity } from './entities/order.entity';
import { OrderItemEntity } from './entities/order-item.entity';
import { ShipmentEntity } from './entities/shipment.entity';
import { RefundEntity } from './entities/refund.entity';
import { OrderQueryService } from './order-query.service';
import { OrderQueryController } from './order-query.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      // Legacy
      Order,
      // v1.5
      OrderEntity,
      OrderItemEntity,
      ShipmentEntity,
      RefundEntity,
    ]),
  ],
  providers: [OrderService, OrderQueryService],
  controllers: [OrderController, OrderQueryController],
  exports: [OrderService, OrderQueryService],
})
export class OrderModule {}
