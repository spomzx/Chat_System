export type Channel =
  | 'TIKTOK_SHOP'
  | 'SHOPEE'
  | 'LAZADA'
  | 'FACEBOOK'
  | 'INSTAGRAM'
  | 'GOOGLE'
  | 'DIRECT'
  | 'OTHER'
  | string;

export type MessageType = 'IN' | 'OUT' | string;

export type MessageStatus = 'PENDING' | 'SENT' | 'FAILED' | string;

export interface ChatMessage {
  id: string;
  type: MessageType;
  text: string;
  createdAt: string; // ISO

  // ✅ 统一：用 channel: Channel（不要再搞 channel?: string）
  channel: Channel;

  storeId: string;
  payload?: any;

  // OUT 专用（可选）
  status?: MessageStatus;
  statusUpdatedAt?: string;
  externalMessageId?: string;
}

export interface ConversationItem {
  id: string; // channelConversationId（比如 demo_001 / c1）
  storeId: string; // 比如 tiktok_th_test
  channel: Channel; // 比如 TIKTOK_SHOP
  createdAt: string;
  updatedAt: string;
  unread: number;
  messages: ChatMessage[];

  // ✅ C-3 多客服锁定字段
  ownerAgentId?: string;
  lockUntil?: string;

  lastEventAt?: string;
  lastText?: string;
}

export interface ConversationGroupItem {
  title: string;
  items: ConversationItem[];
}
