export function createChatState() {
  return {
    conversations: [],
    conversationPagination: {
      nextCursor: null,
      hasMore: true,
      loadingMore: false,
      limit: 30,
    },
    meta: {
      total: 0,
      channels: [],
      statuses: [],
    },
    activeConversationId: null,
    activeConversation: null,
    customer: null,
    messages: [],
    messagePagination: {
      nextCursor: null,
      hasMore: true,
      loadingMore: false,
      limit: 50,
      cacheLimitHit: false,
    },
    currentUser: null,
    filters: {
      search: '',
      channel: 'all',
      status: 'all',
    },
    ui: {
      listLoading: false,
      detailLoading: false,
      sending: false,
      listError: '',
      detailError: '',
      sendingError: '',
    },
    connection: {
      status: 'connecting',
      updatedAt: Date.now(),
    },
    knowledgeSearch: {
      query: '',
      results: [],
      loading: false,
      error: '',
    },
    composerSuggestionContext: null,
    aiRouterResultsByMessage: {},
    aiReplySuggestionsByMessage: {},
    autoReplySentByMessage: {},
  };
}

export function setCurrentUser(state, user) {
  state.currentUser = user || null;
}

export function setConnectionStatus(state, status) {
  state.connection.status = status;
  state.connection.updatedAt = Date.now();
}

export function setListLoading(state, value, error = '') {
  state.ui.listLoading = Boolean(value);
  state.ui.listError = error || '';
}

export function setConversationLoadingMore(state, value) {
  state.conversationPagination.loadingMore = Boolean(value);
}

export function setDetailLoading(state, value, error = '') {
  state.ui.detailLoading = Boolean(value);
  state.ui.detailError = error || '';
}

export function setMessageLoadingMore(state, value) {
  state.messagePagination.loadingMore = Boolean(value);
}

export function setSending(state, value, error = '') {
  state.ui.sending = Boolean(value);
  state.ui.sendingError = error || '';
}

export function setFilters(state, nextFilters) {
  state.filters = {
    ...state.filters,
    ...nextFilters,
  };
}

export function setConversations(state, payload) {
  state.conversations = normalizeConversations(payload?.items);
  state.conversationPagination.nextCursor = payload?.nextCursor || null;
  state.conversationPagination.hasMore = Boolean(payload?.nextCursor);
  state.meta = {
    total: Number(payload?.meta?.total || 0),
    channels: Array.isArray(payload?.meta?.channels) ? payload.meta.channels : [],
    statuses: Array.isArray(payload?.meta?.statuses) ? payload.meta.statuses : [],
  };
}

export function appendConversations(state, payload) {
  const merged = mergeById(state.conversations, normalizeConversations(payload?.items));
  state.conversations = sortConversations(merged);
  state.conversationPagination.nextCursor = payload?.nextCursor || null;
  state.conversationPagination.hasMore = Boolean(payload?.nextCursor);

  const channels = new Set(state.meta.channels);
  const statuses = new Set(state.meta.statuses);
  state.conversations.forEach((item) => {
    if (item.channelType) channels.add(item.channelType);
    if (item.status) statuses.add(item.status);
  });

  state.meta = {
    total: Number(payload?.meta?.total || state.meta.total || 0),
    channels: Array.from(channels).sort(),
    statuses: Array.from(statuses).sort(),
  };
}

export function setActiveConversationId(state, conversationId) {
  state.activeConversationId = conversationId || null;
}

export function setConversationDetail(state, payload) {
  state.activeConversation = payload?.conversation || null;
  state.customer = payload?.customer || null;
}

export function setMessagePage(state, payload) {
  const incoming = normalizeMessages(payload?.messages);
  state.messages = enforceMessageCacheLimit(incoming);
  state.messagePagination.nextCursor = payload?.nextCursor || null;
  state.messagePagination.hasMore = Boolean(payload?.nextCursor);
  state.messagePagination.cacheLimitHit = state.messages.length >= 200;
}

export function prependMessagePage(state, payload) {
  const incoming = normalizeMessages(payload?.messages);
  const merged = mergeById(incoming, state.messages);
  state.messages = enforceMessageCacheLimit(sortMessagesAsc(merged));
  state.messagePagination.nextCursor = payload?.nextCursor || null;
  state.messagePagination.hasMore = Boolean(payload?.nextCursor);
  state.messagePagination.cacheLimitHit = state.messages.length >= 200;
}

export function resetMessagePage(state) {
  state.messages = [];
  state.messagePagination.nextCursor = null;
  state.messagePagination.hasMore = true;
  state.messagePagination.loadingMore = false;
  state.messagePagination.cacheLimitHit = false;
}

export function getFilteredConversations(state) {
  const keyword = String(state.filters.search || '').trim().toLowerCase();
  return state.conversations.filter((item) => {
    const matchesSearch = !keyword
      ? true
      : [
          item.customerDisplayName,
          item.externalCustomerId,
          item.id,
          item.lastMessagePreview,
        ]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(keyword));

    const matchesChannel =
      state.filters.channel === 'all' || item.channelType === state.filters.channel;
    const matchesStatus =
      state.filters.status === 'all' || item.status === state.filters.status;
    return matchesSearch && matchesChannel && matchesStatus;
  });
}

export function getActiveConversationSummary(state) {
  return (
    state.conversations.find((item) => item.id === state.activeConversationId) ||
    null
  );
}

export function upsertConversationSummary(state, partial) {
  if (!partial?.id) return;
  const existing = state.conversations.find((item) => item.id === partial.id) || {};
  const merged = {
    ...existing,
    ...partial,
  };

  const rest = state.conversations.filter((item) => item.id !== partial.id);
  state.conversations = sortConversations([merged, ...rest]);
}

export function setConversationUnread(state, conversationId, unreadCount, lastReadMessageId) {
  upsertConversationSummary(state, {
    id: conversationId,
    unreadCount: Number.isFinite(Number(unreadCount)) ? Number(unreadCount) : 0,
    lastReadMessageId: lastReadMessageId || null,
  });
}

export function addPendingOutboundMessage(state, text) {
  const tempId = `temp_${Date.now()}`;
  state.messages = [
    ...state.messages,
    {
      id: tempId,
      direction: 'OUT',
      senderRole: 'agent',
      type: 'OUT',
      status: 'SENDING',
      createdAt: new Date().toISOString(),
      originalContent: text,
      originalLanguage: 'zh-CN',
      displayContentZh: text,
      displayContentUserLang: '翻译处理中',
      translatedTargetLanguage:
        state.activeConversation?.lastDetectedLanguage ||
        state.activeConversation?.primaryLanguage ||
        '--',
      translationStatus: 'pending',
      translationProvider: state.activeConversation?.translationProvider || 'default',
      errorMessage: null,
      isOptimistic: true,
    },
  ];
  state.messages = enforceMessageCacheLimit(sortMessagesAsc(state.messages));
  return tempId;
}

export function replaceMessage(state, tempId, nextMessage) {
  const replaced = state.messages.map((message) =>
    message.id === tempId ? { ...nextMessage, isOptimistic: false } : message,
  );
  state.messages = enforceMessageCacheLimit(sortMessagesAsc(replaced));
}

export function markPendingFailed(state, tempId, errorMessage) {
  state.messages = state.messages.map((message) =>
    message.id === tempId
      ? {
          ...message,
          status: 'FAILED',
          translationStatus: 'failed',
          errorMessage,
          isOptimistic: true,
        }
      : message,
  );
}

export function setMessageStatus(state, messageId, status) {
  if (!messageId) return;
  state.messages = state.messages.map((message) =>
    message.id === messageId
      ? {
          ...message,
          status: status || message.status,
        }
      : message,
  );
}

export function setMessageAiRouter(state, messageId, aiRouter) {
  if (!messageId || !aiRouter) return;
  state.aiRouterResultsByMessage[messageId] = { ...aiRouter };
  state.messages = state.messages.map((message) =>
    message.id === messageId
      ? {
          ...message,
          aiRouter: { ...aiRouter },
        }
      : message,
  );
}

export function setMessageAiReplySuggestion(state, messageId, aiReplySuggestion) {
  if (!messageId || !aiReplySuggestion) return;
  state.aiReplySuggestionsByMessage[messageId] = { ...aiReplySuggestion };
  state.messages = state.messages.map((message) =>
    message.id === messageId
      ? {
          ...message,
          aiReplySuggestion: { ...aiReplySuggestion },
        }
      : message,
  );
}

export function setAutoReplySent(state, messageId, payload) {
  if (!messageId || !payload) return;
  state.autoReplySentByMessage[messageId] = { ...payload };
  state.messages = state.messages.map((message) =>
    message.id === messageId
      ? { ...message, autoReplySent: { ...payload } }
      : message,
  );
}

export function setComposerSuggestionContext(state, payload) {
  state.composerSuggestionContext = payload ? { ...payload } : null;
}

export function clearComposerSuggestionContext(state) {
  state.composerSuggestionContext = null;
}

export function upsertRealtimeMessage(state, message) {
  if (!message?.id) return;
  const merged = mergeById(state.messages, [message]);
  state.messages = enforceMessageCacheLimit(sortMessagesAsc(merged));
}

export function getLastMessageId(state) {
  return state.messages[state.messages.length - 1]?.id || null;
}

function normalizeConversations(items) {
  const list = Array.isArray(items) ? items : [];
  return sortConversations(list.map((item) => ({ ...item })));
}

function sortConversations(items) {
  return [...items].sort((a, b) => {
    const aTs = new Date(a.lastMessageTime || 0).getTime();
    const bTs = new Date(b.lastMessageTime || 0).getTime();
    if (aTs !== bTs) return bTs - aTs;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });
}

function normalizeMessages(messages) {
  const list = Array.isArray(messages) ? messages : [];
  return sortMessagesAsc(list.map((message) => ({ ...message })));
}

function sortMessagesAsc(messages) {
  return [...messages].sort((a, b) => {
    const aTs = new Date(a.createdAt || 0).getTime();
    const bTs = new Date(b.createdAt || 0).getTime();
    if (aTs !== bTs) return aTs - bTs;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function mergeById(base, incoming) {
  const map = new Map();
  (Array.isArray(base) ? base : []).forEach((item) => {
    if (item?.id) map.set(item.id, { ...item });
  });
  (Array.isArray(incoming) ? incoming : []).forEach((item) => {
    if (!item?.id) return;
    map.set(item.id, {
      ...(map.get(item.id) || {}),
      ...item,
    });
  });
  return Array.from(map.values());
}

function enforceMessageCacheLimit(messages) {
  const list = Array.isArray(messages) ? messages : [];
  if (list.length <= 200) return list;
  return list.slice(-200);
}
