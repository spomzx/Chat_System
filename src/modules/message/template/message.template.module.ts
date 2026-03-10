import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessageTemplateService } from './message.template.service';
import { MessageTemplateController } from './message.template.controller';
import { MessageTemplateEntity } from './message.template.entity';

@Module({
  imports: [TypeOrmModule.forFeature([MessageTemplateEntity])],
  controllers: [MessageTemplateController],
  providers: [MessageTemplateService],
  exports: [MessageTemplateService],
})
export class MessageTemplateModule {}
