import { Module } from '@nestjs/common';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { ConversationModule } from '../conversation/conversation.module';
import { EventsModule } from '../events/events.module';
import { TranslationModule } from '../translation/translation.module';
import { LogsModule } from '../logs/logs.module';

@Module({
  imports: [ConversationModule, EventsModule, TranslationModule, LogsModule],
  controllers: [AgentController],
  providers: [AgentService],
  exports: [AgentService],
})
export class AgentModule {}
