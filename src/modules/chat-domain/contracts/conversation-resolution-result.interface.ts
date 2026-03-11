import { Conversation } from '../../conversation/conversation.entity';

export type ConversationResolutionStrategy =
  | 'by_external_conversation_id'
  | 'by_customer_fallback'
  | 'created_new';

export interface ConversationResolutionResult {
  conversation: Conversation;
  isNewConversation: boolean;
  resolutionStrategy: ConversationResolutionStrategy;
}
