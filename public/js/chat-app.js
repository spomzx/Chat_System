import {
  getConsoleConversationDetail,
  getConsoleConversationsPage,
  getConversationMessagesPage,
  getCurrentUser,
  markConsoleConversationRead,
  redirectToLogin,
  searchProductKnowledge,
  sendConsoleReply,
  createAiFeedback,
} from './chat-api.js';
import {
  renderConversationList,
  renderConversationPane,
  renderCustomerPanel,
  renderFilterOptions,
  renderToolbar,
  scrollMessagesToBottom,
} from './chat-render.js';
import {
  addPendingOutboundMessage,
  appendConversations,
  createChatState,
  getActiveConversationSummary,
  getFilteredConversations,
  getLastMessageId,
  markPendingFailed,
  prependMessagePage,
  replaceMessage,
  resetMessagePage,
  setActiveConversationId,
  setComposerSuggestionContext,
  clearComposerSuggestionContext,
  setConnectionStatus,
  setConversationDetail,
  setConversationLoadingMore,
  setConversationUnread,
  setConversations,
  setCurrentUser,
  setDetailLoading,
  setFilters,
  setListLoading,
  setMessageLoadingMore,
  setMessagePage,
  setMessageAiReplySuggestion,
  setMessageAiRouter,
  setAutoReplySent,
  setMessageStatus,
  setSending,
} from './chat-state.js';
import { createChatSocket } from './chat-ws.js';

const state = createChatState();

const dom = {
  toolbarUserName: document.getElementById('toolbarUserName'),
  toolbarSearch: document.getElementById('toolbarSearch'),
  toolbarChannel: document.getElementById('toolbarChannel'),
  toolbarStatus: document.getElementById('toolbarStatus'),
  toolbarTranslationEngine: document.getElementById('toolbarTranslationEngine'),
  toolbarConnection: document.getElementById('toolbarConnection'),
  toolbarRefresh: document.getElementById('toolbarRefresh'),
  conversationCount: document.getElementById('conversationCount'),
  conversationList: document.getElementById('conversationList'),
  chatTitle: document.getElementById('chatTitle'),
  chatMeta: document.getElementById('chatMeta'),
  messageList: document.getElementById('messageList'),
  composerInput: document.getElementById('composerInput'),
  composerSend: document.getElementById('composerSend'),
  composerStatus: document.getElementById('composerStatus'),
  composerHint: document.getElementById('composerHint'),
  composerError: document.getElementById('composerError'),
  composerTargetLanguage: document.getElementById('composerTargetLanguage'),
  customerPanel: document.getElementById('customerPanel'),
};

let socketClient = null;
let listRefreshTimer = null;
let detailRefreshTimer = null;
let fallbackRefreshTimer = null;
let joinedConversationId = null;

function renderApp() {
  const filteredConversations = getFilteredConversations(state);
  renderToolbar(dom, state, filteredConversations);
  renderFilterOptions(dom.toolbarChannel, state.meta.channels, state.filters.channel, '全部渠道');
  renderFilterOptions(dom.toolbarStatus, state.meta.statuses, state.filters.status, '全部状态');
  renderConversationList(
    dom,
    state,
    filteredConversations,
    handleConversationSelect,
    handleLoadMoreConversations,
  );
  renderConversationPane(dom, state, getActiveConversationSummary(state), {
    onLoadHistory: handleLoadMoreMessages,
    onApplySuggestion: handleApplySuggestion,
    onSuggestionFeedback: handleSuggestionFeedback,
    onRetryMessage: handleRetryMessage,
  });
  renderCustomerPanel(dom, state);
  bindKnowledgeSearchControls();
}

function bindKnowledgeSearchControls() {
  const input = document.getElementById('kbSearchInput');
  const button = document.getElementById('kbSearchBtn');
  if (!input || !button) return;

  input.value = state.knowledgeSearch.query || '';
  button.disabled = state.knowledgeSearch.loading;

  button.onclick = () => {
    runKnowledgeSearch(input.value).catch(handleAppError);
  };

  input.onkeydown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      runKnowledgeSearch(input.value).catch(handleAppError);
    }
  };
}

async function runKnowledgeSearch(rawQuery) {
  const query = String(rawQuery || '').trim();
  state.knowledgeSearch.query = query;
  state.knowledgeSearch.error = '';

  if (!query) {
    state.knowledgeSearch.results = [];
    renderApp();
    return;
  }

  state.knowledgeSearch.loading = true;
  renderApp();

  try {
    const result = await searchProductKnowledge({
      query,
      limit: 5,
      channel: state.activeConversation?.channelType || undefined,
    });
    state.knowledgeSearch.results = Array.isArray(result) ? result : [];
    state.knowledgeSearch.error = '';
  } catch (error) {
    state.knowledgeSearch.results = [];
    state.knowledgeSearch.error = error?.message || '知识库搜索失败';
  } finally {
    state.knowledgeSearch.loading = false;
    renderApp();
  }
}

function scheduleListRefresh(delay = 150) {
  clearTimeout(listRefreshTimer);
  listRefreshTimer = window.setTimeout(() => {
    refreshConversationHead().catch(handleAppError);
  }, delay);
}

function scheduleDetailRefresh(delay = 150) {
  if (!state.activeConversationId) return;
  clearTimeout(detailRefreshTimer);
  detailRefreshTimer = window.setTimeout(() => {
    refreshActiveConversationMessages().catch(handleAppError);
  }, delay);
}

function attachSocket() {
  const token = localStorage.getItem('access_token') || '';
  socketClient = createChatSocket({
    token,
    onStatus(status) {
      setConnectionStatus(state, status);
      renderApp();
    },
    onEvent(eventName, payload) {
      const conversationId = payload?.conversationId;

      if (eventName === 'message_status_changed' && payload?.messageId) {
        setMessageStatus(state, payload.messageId, payload.status);
        renderApp();
      }

      if (eventName === 'ai_router_result_ready' && payload?.messageId) {
        setMessageAiRouter(state, payload.messageId, payload);
        renderApp();
      }

      if (eventName === 'ai_reply_suggestion_ready' && payload?.messageId) {
        setMessageAiReplySuggestion(state, payload.messageId, payload);

              if (eventName === 'auto_reply_sent' && payload?.messageId) {
                setAutoReplySent(state, payload.messageId, payload);
                renderApp();
              }
        renderApp();
      }

      if (conversationId) {
        scheduleListRefresh(80);
      }
      if (conversationId && conversationId === state.activeConversationId) {
        scheduleDetailRefresh(80);
      }
      if (eventName === 'connected' && state.activeConversationId) {
        joinConversationRoom(state.activeConversationId);
      }
    },
  });
}

function joinConversationRoom(conversationId) {
  if (!socketClient) return;
  if (joinedConversationId && joinedConversationId !== conversationId) {
    socketClient.leaveConversation(joinedConversationId);
  }
  joinedConversationId = conversationId;
  socketClient.joinConversation(conversationId);
}

function startFallbackRefresh() {
  clearInterval(fallbackRefreshTimer);
  fallbackRefreshTimer = window.setInterval(() => {
    scheduleListRefresh(0);
    if (state.activeConversationId) {
      scheduleDetailRefresh(0);
    }
  }, 20000);
}

async function hydrateUser() {
  const localUser = safeParse(localStorage.getItem('user'));
  if (localUser) {
    setCurrentUser(state, localUser);
    renderApp();
  }

  try {
    const currentUser = await getCurrentUser();
    setCurrentUser(state, currentUser);
    localStorage.setItem('user', JSON.stringify(currentUser));
  } catch (error) {
    if (error?.status === 401) {
      redirectToLogin();
      return;
    }
  }
}

async function loadConversations({ preserveSelection = true, silent = false } = {}) {
  if (!silent) {
    setListLoading(state, true);
    renderApp();
  }

  try {
    const payload = await getConsoleConversationsPage({
      limit: state.conversationPagination.limit,
    });

    setConversations(state, payload);
    setListLoading(state, false);

    const nextSelection =
      preserveSelection && state.conversations.some((item) => item.id === state.activeConversationId)
        ? state.activeConversationId
        : state.conversations[0]?.id || null;

    renderApp();

    if (nextSelection && nextSelection !== state.activeConversationId) {
      await handleConversationSelect(nextSelection, { skipListRefresh: true });
      return;
    }

    if (!nextSelection) {
      setActiveConversationId(state, null);
      setConversationDetail(state, null);
      resetMessagePage(state);
      renderApp();
    }
  } catch (error) {
    setListLoading(state, false, error.message || '会话列表加载失败');
    renderApp();
    throw error;
  }
}

async function refreshConversationHead() {
  const payload = await getConsoleConversationsPage({
    limit: state.conversationPagination.limit,
  });
  appendConversations(state, payload);
  renderApp();
}

async function handleLoadMoreConversations() {
  if (
    !state.conversationPagination.hasMore ||
    state.conversationPagination.loadingMore ||
    !state.conversationPagination.nextCursor
  ) {
    return;
  }

  setConversationLoadingMore(state, true);
  renderApp();
  try {
    const payload = await getConsoleConversationsPage({
      limit: state.conversationPagination.limit,
      cursor: state.conversationPagination.nextCursor,
    });
    appendConversations(state, payload);
  } finally {
    setConversationLoadingMore(state, false);
    renderApp();
  }
}

async function loadConversationDetail(conversationId, { silent = false } = {}) {
  setActiveConversationId(state, conversationId);
  if (!silent) {
    setDetailLoading(state, true);
    renderApp();
  }

  try {
    const payload = await getConsoleConversationDetail(conversationId);
    setConversationDetail(state, payload.data || payload);
    setDetailLoading(state, false);
    renderApp();
  } catch (error) {
    setDetailLoading(state, false, error.message || '会话详情加载失败');
    renderApp();
    throw error;
  }
}

async function loadLatestMessages(conversationId, { keepBottom = true } = {}) {
  const payload = await getConversationMessagesPage(conversationId, {
    limit: state.messagePagination.limit,
  });
  setMessagePage(state, payload);
  renderApp();
  if (keepBottom) {
    scrollMessagesToBottom(dom);
  }
}

async function refreshActiveConversationMessages() {
  if (!state.activeConversationId) return;
  await loadLatestMessages(state.activeConversationId, { keepBottom: false });
}

async function handleLoadMoreMessages() {
  if (!state.activeConversationId) return;
  if (state.messagePagination.cacheLimitHit) return;
  if (!state.messagePagination.hasMore || state.messagePagination.loadingMore) return;
  if (!state.messagePagination.nextCursor) return;

  const beforeHeight = dom.messageList.scrollHeight;
  const beforeTop = dom.messageList.scrollTop;

  setMessageLoadingMore(state, true);
  renderApp();

  try {
    const payload = await getConversationMessagesPage(state.activeConversationId, {
      limit: state.messagePagination.limit,
      cursor: state.messagePagination.nextCursor,
    });
    prependMessagePage(state, payload);
  } finally {
    setMessageLoadingMore(state, false);
    renderApp();

    const afterHeight = dom.messageList.scrollHeight;
    dom.messageList.scrollTop = Math.max(0, afterHeight - beforeHeight + beforeTop);
  }
}

async function markActiveConversationRead() {
  if (!state.activeConversationId) return;
  const lastMessageId = getLastMessageId(state);

  const result = await markConsoleConversationRead(
    state.activeConversationId,
    lastMessageId || undefined,
  );

  setConversationUnread(
    state,
    state.activeConversationId,
    Number(result?.unreadCount || 0),
    result?.lastReadMessageId,
  );

  if (state.activeConversation) {
    state.activeConversation.unreadCount = Number(result?.unreadCount || 0);
    state.activeConversation.lastReadMessageId = result?.lastReadMessageId || null;
  }
}

async function handleConversationSelect(conversationId, { skipListRefresh = false } = {}) {
  if (!conversationId) return;
  clearComposerSuggestionContext(state);
  joinConversationRoom(conversationId);
  resetMessagePage(state);
  renderApp();

  await loadConversationDetail(conversationId, { silent: false });
  await loadLatestMessages(conversationId, { keepBottom: true });
  await markActiveConversationRead().catch(() => null);

  if (!skipListRefresh) {
    scheduleListRefresh(120);
  }
}

async function handleSendReply() {
  const text = String(dom.composerInput.value || '').trim();
  if (!text || !state.activeConversationId || state.ui.sending) return;

  const suggestionContext = state.composerSuggestionContext
    ? {
        messageId: state.composerSuggestionContext.messageId,
        sourceId: state.composerSuggestionContext.sourceId,
        originalSuggestionText: state.composerSuggestionContext.originalSuggestionText,
      }
    : undefined;

  setSending(state, true);
  const tempId = addPendingOutboundMessage(state, text);
  dom.composerInput.value = '';
  renderApp();
  scrollMessagesToBottom(dom);

  try {
    const response = await sendConsoleReply(state.activeConversationId, text, {
      aiSuggestionContext: suggestionContext,
    });
    if (response?.message) {
      replaceMessage(state, tempId, response.message);
    } else {
      setMessageStatus(state, tempId, 'SENT');
    }
    clearComposerSuggestionContext(state);
    setSending(state, false);
    renderApp();
    scrollMessagesToBottom(dom);
    scheduleListRefresh(100);
    scheduleDetailRefresh(100);
  } catch (error) {
    markPendingFailed(state, tempId, error.message || '发送失败');
    setSending(state, false, error.message || '发送失败');
    renderApp();
    scrollMessagesToBottom(dom);
  }
}

async function handleRetryMessage(messageId) {
  const failedMessage = state.messages.find((item) => item.id === messageId);
  if (!failedMessage) return;

  const retryText = String(failedMessage.originalContent || '').trim();
  if (!retryText || !state.activeConversationId) return;

  state.messages = state.messages.map((item) =>
    item.id === messageId
      ? {
          ...item,
          status: 'SENDING',
          errorMessage: null,
        }
      : item,
  );
  renderApp();

  try {
    const response = await sendConsoleReply(state.activeConversationId, retryText);
    if (response?.message) {
      replaceMessage(state, messageId, response.message);
    } else {
      setMessageStatus(state, messageId, 'SENT');
    }
    renderApp();
    scheduleListRefresh(100);
    scheduleDetailRefresh(100);
  } catch (error) {
    markPendingFailed(state, messageId, error.message || '重试失败');
    renderApp();
  }
}

function handleApplySuggestion(messageId) {
  if (!messageId || !state.activeConversationId) return;
  const message = state.messages.find((item) => item.id === messageId);
  const suggestionText = String(
    message?.aiReplySuggestion?.suggestionTextZh || '',
  ).trim();
  const sourceId = String(message?.aiReplySuggestion?.sourceId || '').trim();

  if (!suggestionText) return;

  setComposerSuggestionContext(state, {
    messageId,
    sourceId,
    originalSuggestionText: suggestionText,
  });

  dom.composerInput.value = suggestionText;
  dom.composerInput.focus();
  dom.composerInput.setSelectionRange(
    suggestionText.length,
    suggestionText.length,
  );
}

async function handleSuggestionFeedback(messageId, feedbackType) {
  if (!messageId || !feedbackType || !state.activeConversationId) return;
  const message = state.messages.find((item) => item.id === messageId);
  const sourceId = String(message?.aiReplySuggestion?.sourceId || '').trim();
  if (!sourceId) return;

  try {
    await createAiFeedback({
      conversationId: state.activeConversationId,
      messageId,
      sourceType: 'suggestion',
      sourceId,
      feedbackType,
      originalSuggestionText: String(
        message?.aiReplySuggestion?.suggestionTextZh || '',
      ).trim(),
    });
  } catch (error) {
    console.error('createAiFeedback failed', error);
  }
}

function bindEvents() {
  dom.toolbarSearch.addEventListener('input', (event) => {
    setFilters(state, { search: event.target.value });
    renderApp();
  });

  dom.toolbarChannel.addEventListener('change', (event) => {
    setFilters(state, { channel: event.target.value });
    renderApp();
  });

  dom.toolbarStatus.addEventListener('change', (event) => {
    setFilters(state, { status: event.target.value });
    renderApp();
  });

  dom.toolbarRefresh.addEventListener('click', async () => {
    await loadConversations({ preserveSelection: true, silent: false }).catch(handleAppError);
    if (state.activeConversationId) {
      await loadConversationDetail(state.activeConversationId, { silent: true }).catch(handleAppError);
      await loadLatestMessages(state.activeConversationId, { keepBottom: false }).catch(handleAppError);
    }
  });

  dom.conversationList.addEventListener('scroll', () => {
    const nearBottom =
      dom.conversationList.scrollTop + dom.conversationList.clientHeight >=
      dom.conversationList.scrollHeight - 40;
    if (nearBottom) {
      handleLoadMoreConversations().catch(handleAppError);
    }
  });

  dom.messageList.addEventListener('scroll', () => {
    if (dom.messageList.scrollTop <= 80) {
      handleLoadMoreMessages().catch(handleAppError);
    }
  });

  dom.composerSend.addEventListener('click', handleSendReply);
  dom.composerInput.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      handleSendReply();
    }
  });
}

function handleAppError(error) {
  if (error?.status === 401) {
    redirectToLogin();
    return;
  }
  console.error(error);
}

function safeParse(value) {
  try {
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

async function bootstrap() {
  bindEvents();
  renderApp();
  await hydrateUser();
  await loadConversations({ preserveSelection: false, silent: false }).catch(handleAppError);
  attachSocket();
  if (state.activeConversationId) {
    joinConversationRoom(state.activeConversationId);
  }
  startFallbackRefresh();
}

bootstrap().catch(handleAppError);
