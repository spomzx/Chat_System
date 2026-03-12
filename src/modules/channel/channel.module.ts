import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChannelController } from './channel.controller';
import { ChannelBinding } from './channel.entity';
import { ChannelService } from './channel.service';
import { ChannelAccount } from './channel-account.entity';
import { ChannelAccountService } from './channel-account.service';

@Module({
  imports: [TypeOrmModule.forFeature([ChannelBinding, ChannelAccount])],
  controllers: [ChannelController],
  providers: [ChannelService, ChannelAccountService],
  exports: [ChannelService, ChannelAccountService],
})
export class ChannelModule {}
