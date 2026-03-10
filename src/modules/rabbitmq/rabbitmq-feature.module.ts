import { Module } from '@nestjs/common';
import { RabbitMQModule } from './rabbitmq.module';
import { EventService } from './events/event.service';
import { TaskService } from './tasks/task.service';
import { RabbitMQController } from './rabbitmq.controller';

@Module({
  imports: [RabbitMQModule],
  controllers: [RabbitMQController],
  providers: [EventService, TaskService],
  exports: [EventService, TaskService],
})
export class RabbitMQFeatureModule {}
