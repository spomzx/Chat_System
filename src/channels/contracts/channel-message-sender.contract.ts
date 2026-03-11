export interface ChannelMessageSender {
  sendMessage(input: {
    channelType: string;
    channelAccountId: string;
    externalConversationId: string;
    contentType?: string;
    content: string;
    metadata?: Record<string, unknown>;
  }): Promise<{
    ok: boolean;
    externalMessageId?: string;
    error?: string;
  }>;
}
