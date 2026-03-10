import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataExportController } from './data-export.controller';
import { DataExportService } from './data-export.service';
import { Order } from '../order/order.entity';
import { Conversation } from '../conversation/conversation.entity';
import { Message } from '../message/message.entity';
import { Coupon } from '../coupon/coupon.entity';
import { Analytics } from '../analytics/analytics.entity';
import { SystemLog } from '../logs/log.entity';
import { User } from '../user/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      Conversation,
      Message,
      Coupon,
      Analytics,
      SystemLog,
      User,
    ]),
  ],
  controllers: [DataExportController],
  providers: [DataExportService],
})
export class DataExportModule {}
