import { Module } from '@nestjs/common';
import { TestController } from './test.controller';
import { MessageModule } from '../message/message.module';

@Module({
  imports: [MessageModule],
  controllers: [TestController],
})
export class TestModule {}
