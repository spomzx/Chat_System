import { ChannelSendParams, ChannelSendResult } from './types/channel-message.types';

export interface ChannelAdapter {
  sendMessage(params: ChannelSendParams): Promise<ChannelSendResult>;

  getName(): string;
}
