import { Injectable } from '@nestjs/common';
import { AgentResponderPort } from '../../core/contracts/agent-responder.port';

@Injectable()
export class NoopAgentResponderService implements AgentResponderPort {
  isEnabled(): boolean {
    return false;
  }

  async generateReply(): Promise<string> {
    return '';
  }
}
