import { UnifiedInboundMessage } from './unified-inbound-message.contract';

export interface ChannelWebhookHandler {
  readonly channelType: string;

  parseInboundMessage(payload: Record<string, unknown>): Promise<UnifiedInboundMessage[]>;
}
