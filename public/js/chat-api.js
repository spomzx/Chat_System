function resolveApiBase() {
  if (window.API_BASE) return window.API_BASE;
  if (window.APP_CONFIG?.API_BASE) return window.APP_CONFIG.API_BASE;
  return window.location.origin || 'http://localhost:4000';
}

function getAuthHeaders() {
  const token = localStorage.getItem('access_token');
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

async function parseResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return response.text();
  }
  return response.json();
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
  });

  const payload = await parseResponse(response).catch(() => null);

  if (!response.ok) {
    const error = new Error(
      payload?.message || payload?.error || `${response.status} ${response.statusText}`,
    );
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

const API_BASE = resolveApiBase();
const CONSOLE_ROOT = `${API_BASE}/api/v1/console`;
const AUTH_ROOT = `${API_BASE}/api/v1/auth`;
const CONVERSATION_ROOT = `${API_BASE}/api/v1/conversation`;
const PRODUCT_KNOWLEDGE_ROOT = `${API_BASE}/api/v1/product-knowledge`;
const AI_FEEDBACK_ROOT = `${API_BASE}/api/v1/ai-feedback`;

export async function getCurrentUser() {
  return fetchJson(`${AUTH_ROOT}/me`, {
    method: 'GET',
  });
}

export async function getConsoleConversations() {
  return fetchJson(`${CONSOLE_ROOT}/conversations`, {
    method: 'GET',
  });
}

  export async function getConsoleConversationsPage({ limit = 30, cursor = '' } = {}) {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    if (cursor) {
      params.set('cursor', String(cursor));
    }

    return fetchJson(`${CONSOLE_ROOT}/conversations?${params.toString()}`, {
      method: 'GET',
    });
  }

export async function getConsoleConversationDetail(conversationId) {
  return fetchJson(`${CONSOLE_ROOT}/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'GET',
  });
}

  export async function getConversationMessagesPage(
    conversationId,
    { limit = 50, cursor = '' } = {},
  ) {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    if (cursor) {
      params.set('cursor', String(cursor));
    }

    return fetchJson(
      `${CONSOLE_ROOT}/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`,
      {
        method: 'GET',
      },
    );
  }

export async function markConversationRead(conversationId) {
  return fetchJson(`${CONVERSATION_ROOT}/${encodeURIComponent(conversationId)}/read`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

  export async function markConsoleConversationRead(conversationId, lastReadMessageId) {
    return fetchJson(`${CONSOLE_ROOT}/conversations/${encodeURIComponent(conversationId)}/read`, {
      method: 'POST',
      body: JSON.stringify({
        lastReadMessageId: lastReadMessageId || undefined,
      }),
    });
  }

export async function sendConsoleReply(conversationId, text, options = {}) {
  return fetchJson(`${CONSOLE_ROOT}/conversations/${encodeURIComponent(conversationId)}/reply`, {
    method: 'POST',
    body: JSON.stringify({
      text,
      ...(options.aiSuggestionContext
        ? { aiSuggestionContext: options.aiSuggestionContext }
        : {}),
    }),
  });
}

export async function createAiFeedback(payload) {
  return fetchJson(`${AI_FEEDBACK_ROOT}`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export async function searchProductKnowledge({ query, limit = 5, channel, catalogId, languageCode } = {}) {
  const params = new URLSearchParams();
  params.set('query', String(query || '').trim());
  params.set('limit', String(limit || 5));
  if (channel) params.set('channel', String(channel));
  if (catalogId) params.set('catalogId', String(catalogId));
  if (languageCode) params.set('languageCode', String(languageCode));

  return fetchJson(`${PRODUCT_KNOWLEDGE_ROOT}/search?${params.toString()}`, {
    method: 'GET',
  });
}

export function redirectToLogin() {
  window.location.href = '/auth.html';
}