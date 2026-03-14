export enum ContextMessageRole {
  USER = 'USER',
  AGENT = 'AGENT',
  AI = 'AI',
}

export interface ConversationContextMessage {
  role: ContextMessageRole;
  /** 原文内容 */
  content: string;
  /** 中文翻译内容（入站消息）或中文原文（出站消息） */
  translatedContent?: string;
  createdAt: string;
}

export interface ConversationContext {
  conversationId: string;
  messages: ConversationContextMessage[];
  totalLoaded: number;
}
