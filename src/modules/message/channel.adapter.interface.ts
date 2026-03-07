export interface ChannelAdapter {
  sendMessage(params: {
    storeId: string;
    conversationId: string;
    text: string;
  }): Promise<{ ok: boolean; externalMessageId?: string; error?: any }>;
  
  getName(): string;
}