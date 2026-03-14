import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessageModule } from '../message/message.module';
import { WebSocketModule } from '../websocket/websocket.module';
import { AutoReplyLog } from './auto-reply-log.entity';
import { AutoReplyConfig } from './auto-reply-config.entity';
import { Message } from '../message/message.entity';
import { AutoReplyPolicyService } from './auto-reply-policy.service';
import { AutoReplyService } from './auto-reply.service';
import { AutoReplyConfigService } from './auto-reply-config.service';
import { AutoReplyAdminController } from './auto-reply-admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([AutoReplyLog, AutoReplyConfig, Message]),
    forwardRef(() => MessageModule),
    WebSocketModule,
  ],
  controllers: [AutoReplyAdminController],
  providers: [AutoReplyService, AutoReplyPolicyService, AutoReplyConfigService],
  exports: [AutoReplyService, AutoReplyConfigService],
})
export class AutoReplyEngineModule {}
