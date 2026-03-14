export function createChatSocket({ token, onStatus, onEvent }) {
  if (typeof window.io !== 'function') {
    onStatus?.('unsupported');
    return createNoopClient();
  }

  const origin = window.SOCKET_URL || window.APP_CONFIG?.SOCKET_URL || window.location.origin;
  const socket = window.io(`${origin}/chat`, {
    transports: ['websocket', 'polling'],
    withCredentials: true,
    auth: token ? { token: `Bearer ${token}` } : {},
  });

  socket.on('connect', () => onStatus?.('connected'));
  socket.on('disconnect', () => onStatus?.('disconnected'));
  socket.on('connect_error', () => onStatus?.('error'));

  [
    'connected',
    'message_status_changed',
    'conversation_message_display_ready',
    'message_display_ready',
    'ai_router_result_ready',
    'ai_reply_suggestion_ready',
    'new_message',
    'message_read',
    'customer_online',
    'customer_offline',
  ].forEach((eventName) => {
    socket.on(eventName, (payload) => onEvent?.(eventName, payload));
  });

  return {
    joinConversation(conversationId) {
      if (!conversationId) return;
      socket.emit('join_conversation', { conversationId });
    },
    leaveConversation(conversationId) {
      if (!conversationId) return;
      socket.emit('leave_conversation', { conversationId });
    },
    disconnect() {
      socket.disconnect();
    },
  };
}

function createNoopClient() {
  return {
    joinConversation() {},
    leaveConversation() {},
    disconnect() {},
  };
}