import { Module } from '@nestjs/common';
import { AGENT_RESPONDER } from '../core/contracts/agent-responder.port';
import { NoopAgentResponderService } from './core/noop-agent-responder.service';

@Module({
  providers: [
    NoopAgentResponderService,
    {
      provide: AGENT_RESPONDER,
      useExisting: NoopAgentResponderService,
    },
  ],
  exports: [AGENT_RESPONDER, NoopAgentResponderService],
})
export class AiModule {}
