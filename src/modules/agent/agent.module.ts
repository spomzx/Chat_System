import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { ConversationModule } from '../conversation/conversation.module';
import { EventsModule } from '../events/events.module';
import { TranslationModule } from '../translation/translation.module';
import { LogsModule } from '../logs/logs.module';
import { Agent } from './entities/agent.entity';
import { AgentSkill } from './entities/agent-skill.entity';
import { AgentAssignment } from './entities/agent-assignment.entity';
import { AgentPerformance } from './entities/agent-performance.entity';
import { DebugModule } from '../../common/debug/debug.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Agent, AgentSkill, AgentAssignment, AgentPerformance]),
    ConversationModule,
    EventsModule,
    TranslationModule,
    LogsModule,
    DebugModule,
  ],
  controllers: [AgentController],
  providers: [AgentService],
  exports: [AgentService],
})
// TODO(architecture-round-3): split this optional module into agent-core and
// agent-advanced to separate basic online/claim flow from advanced routing/KPI.
export class AgentModule {}
