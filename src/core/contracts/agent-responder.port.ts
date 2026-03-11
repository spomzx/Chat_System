export const AGENT_RESPONDER = Symbol('AGENT_RESPONDER');

export interface AgentResponderPort {
  isEnabled(): boolean;
  generateReply(input: {
    conversationId: string;
    storeId: string;
    channel: string;
    text: string;
  }): Promise<string>;
}
