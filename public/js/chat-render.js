function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDateTime(value) {
  if (!value) return '未记录';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '未记录';
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusClass(status) {
  const normalized = String(status || '').trim().toLowerCase();
  if (['open', 'connected', 'translated', 'sent', 'display_ready'].includes(normalized)) {
    return 'is-open';
  }
  if (['pending', 'queued_to_send', 'queued_for_translation', 'sending', 'translating'].includes(normalized)) {
    return 'is-pending';
  }
  if (['closed', 'failed', 'send_failed'].includes(normalized)) {
    return 'is-closed';
  }
  return '';
}

function renderStateBlock(title, desc, className = 'empty-state') {
  return `
    <div class="${className}">
      <div class="state-stack">
        <div class="state-title">${escapeHtml(title)}</div>
        <div class="state-desc">${escapeHtml(desc)}</div>
      </div>
    </div>
  `;
}

function renderMessageLine(label, content, secondary = false) {
  return `
    <div class="message-line ${secondary ? 'message-line-secondary' : ''}">
      <div class="message-line-label">${escapeHtml(label)}</div>
      <p class="message-line-content">${escapeHtml(content)}</p>
    </div>
  `;
}

function renderAiRouterSummary(aiRouter) {
  if (!aiRouter) return '';

  const intent = String(aiRouter.detectedIntent || '--').trim();
  const routeTarget = String(aiRouter.routeTarget || '--').trim();
  const toolName = String(aiRouter.toolName || '--').trim();
  const fallbackToHuman = Boolean(aiRouter.fallbackToHuman);
  const toolResultSummary = String(aiRouter.toolResultSummary || '').trim();
  const reason = String(aiRouter.reason || '').trim();

  const parts = [
    `意图: ${intent}`,
    `路由: ${routeTarget}`,
    `工具: ${toolName}`,
  ];

  if (toolResultSummary) {
    parts.push(`结果摘要: ${toolResultSummary}`);
  }
  if (fallbackToHuman) {
    parts.push('建议: 转人工');
  }
  if (reason) {
    parts.push(`原因: ${reason}`);
  }

  return `<div class="state-desc">AI Router | ${escapeHtml(parts.join(' | '))}</div>`;
}

function renderAiReplySuggestion(aiReplySuggestion, messageId) {
  if (!aiReplySuggestion) return '';

  const suggestionType = String(aiReplySuggestion.suggestionType || '--').trim();
  const suggestionTextZh = String(aiReplySuggestion.suggestionTextZh || '').trim();
  const suggestionTextUserLang = String(
    aiReplySuggestion.suggestionTextUserLang || '',
  ).trim();
  const targetLanguage = String(aiReplySuggestion.targetLanguage || '').trim();
  const reason = String(aiReplySuggestion.reason || '').trim();

  if (!suggestionTextZh) return '';

  return `
    <div class="message-line message-line-secondary">
      <div class="message-line-label">AI 建议回复 ${escapeHtml(suggestionType)}</div>
      <p class="message-line-content">${escapeHtml(suggestionTextZh)}</p>
      ${
        suggestionTextUserLang
          ? `<p class="message-line-content">${escapeHtml(
              `用户语言预览${targetLanguage ? ` ${targetLanguage}` : ''}: ${suggestionTextUserLang}`,
            )}</p>`
          : ''
      }
      ${reason ? `<div class="state-desc">${escapeHtml(reason)}</div>` : ''}
      <div class="message-tags">
        <button class="message-tag" data-feedback-message-id="${escapeHtml(messageId)}" data-feedback-type="thumbs_up" type="button">👍</button>
        <button class="message-tag" data-feedback-message-id="${escapeHtml(messageId)}" data-feedback-type="thumbs_down" type="button">👎</button>
        <button class="message-tag" data-fill-reply-message-id="${escapeHtml(messageId)}" type="button">一键填入</button>
      </div>
    </div>
  `;
}

function renderAutoReplySentBadge(autoReplySent) {
  if (!autoReplySent?.intent) return '';
  const replyText = String(autoReplySent.replyText || '').trim();
  const confidence = Number(autoReplySent.confidenceScore || 0).toFixed(2);
  return `
    <div class="message-line message-line-secondary">
      <div class="message-line-label">
        <span class="message-tag" style="background:#e8f5e9;color:#2e7d32;padding:2px 8px;border-radius:4px;font-weight:600;">AI Auto Reply</span>
        <span class="message-tag" style="margin-left:4px;">Auto</span>
        <span class="message-tag" style="margin-left:4px;">置信度 ${escapeHtml(confidence)}</span>
      </div>
      ${replyText ? `<p class="message-line-content">${escapeHtml(replyText)}</p>` : ''}
    </div>
  `;
}

function formatChannelLabel(channel) {
  const normalized = String(channel || '').trim().toLowerCase();
  if (normalized === 'tiktok' || normalized === 'tiktok_shop') return 'TikTok';
  if (normalized === 'shopify') return 'Shopify';
  return channel || 'unknown';
}

export function renderToolbar(dom, state, filteredConversations) {
  const activeProvider = state.activeConversation?.translationProvider || 'default';
  dom.toolbarUserName.textContent = state.currentUser?.username || '未登录';
  dom.toolbarTranslationEngine.textContent = `翻译引擎：${activeProvider}`;

  const connectionStatusMap = {
    connected: '实时已连接',
    connecting: '实时连接中',
    disconnected: '实时已断开',
    error: '实时异常',
    unsupported: '浏览器不支持',
  };
  dom.toolbarConnection.textContent =
    connectionStatusMap[state.connection.status] || '实时连接中';
  dom.toolbarConnection.className = `toolbar-chip toolbar-chip-connection ${statusClass(state.connection.status)}`;

  dom.conversationCount.textContent = `${filteredConversations.length}/${state.meta.total}`;
}

export function renderFilterOptions(selectElement, options, currentValue, defaultLabel) {
  const safeOptions = Array.isArray(options) ? options : [];
  const nextHtml = [
    `<option value="all">${escapeHtml(defaultLabel)}</option>`,
    ...safeOptions.map(
      (option) => `<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`,
    ),
  ].join('');

  if (selectElement.innerHTML !== nextHtml) {
    selectElement.innerHTML = nextHtml;
  }
  selectElement.value = currentValue || 'all';
}

export function renderConversationList(dom, state, items, onSelect, onLoadMore) {
  if (state.ui.listLoading && items.length === 0) {
    dom.conversationList.innerHTML = renderStateBlock('会话加载中', '正在同步最新会话摘要与未读状态。', 'loading-state');
    return;
  }

  if (state.ui.listError) {
    dom.conversationList.innerHTML = renderStateBlock('会话加载失败', state.ui.listError, 'error-state');
    return;
  }

  if (!items.length) {
    dom.conversationList.innerHTML = renderStateBlock('暂无会话', '当前筛选条件下没有可显示的会话。');
    return;
  }

  dom.conversationList.innerHTML = `
    <div class="conversation-list">
      ${items
        .map((item) => {
          const isActive = item.id === state.activeConversationId;
          return `
            <button class="conversation-item ${isActive ? 'active' : ''}" data-conversation-id="${escapeHtml(item.id)}" type="button">
              <div class="conversation-row conversation-row-top">
                <div class="conversation-name">${escapeHtml(item.customerDisplayName || item.id)}</div>
                <div class="conversation-time">${escapeHtml(formatDateTime(item.lastMessageTime))}</div>
              </div>
              <div class="conversation-row">
                <span class="status-chip ${statusClass(item.status)}">${escapeHtml(item.status || 'open')}</span>
                <span class="meta-chip">${escapeHtml(item.channelType || 'unknown')}</span>
                                <span class="meta-chip">${escapeHtml(formatChannelLabel(item.channelType || 'unknown'))}</span>
                <span class="meta-chip">${escapeHtml(item.detectedLanguage || '--')}</span>
                ${item.unreadCount ? `<span class="panel-count">${escapeHtml(item.unreadCount)}</span>` : ''}
              </div>
              <div class="conversation-preview">${escapeHtml(item.lastMessagePreview || '暂无消息')}</div>
            </button>
          `;
        })
        .join('')}
      <div class="conversation-list-footer">
        ${
          state.conversationPagination.loadingMore
            ? '<div class="state-desc">正在加载更多会话...</div>'
            : state.conversationPagination.hasMore
              ? '<button class="toolbar-refresh" data-load-more-conversations type="button">加载更多会话</button>'
              : '<div class="state-desc">会话已全部加载</div>'
        }
      </div>
    </div>
  `;

  dom.conversationList.querySelectorAll('[data-conversation-id]').forEach((button) => {
    button.addEventListener('click', () => onSelect(button.getAttribute('data-conversation-id')));
  });

  const loadMoreButton = dom.conversationList.querySelector('[data-load-more-conversations]');
  if (loadMoreButton) {
    loadMoreButton.addEventListener('click', () => onLoadMore?.());
  }
}

export function renderConversationPane(dom, state, summary, actions = {}) {
  const conversation = state.activeConversation;
  const customer = state.customer;

  dom.chatTitle.textContent = customer?.displayName || summary?.customerDisplayName || '请选择会话';
  dom.composerTargetLanguage.textContent =
    conversation?.lastDetectedLanguage || conversation?.primaryLanguage || '--';

  if (!state.activeConversationId) {
    dom.chatMeta.textContent = '左侧选择一个会话后，这里会展示双语消息流。';
    dom.messageList.innerHTML = renderStateBlock('等待选择会话', '请选择一个会话开始查看双语消息与发送回复。');
    dom.composerHint.textContent = '未选择会话';
    dom.composerStatus.textContent = '未发送';
    dom.composerSend.disabled = true;
    return;
  }

  if (state.ui.detailLoading && state.messages.length === 0) {
    dom.chatMeta.textContent = '正在获取会话详情与消息记录。';
    dom.messageList.innerHTML = renderStateBlock('会话加载中', '正在同步消息内容、翻译状态与侧栏数据。', 'loading-state');
    dom.composerSend.disabled = true;
    return;
  }

  if (state.ui.detailError) {
    dom.chatMeta.textContent = '会话详情加载失败';
    dom.messageList.innerHTML = renderStateBlock('会话加载失败', state.ui.detailError, 'error-state');
    dom.composerSend.disabled = true;
    return;
  }

  dom.chatMeta.innerHTML = [
    `<span class="status-chip ${statusClass(conversation?.status)}">${escapeHtml(conversation?.status || summary?.status || 'open')}</span>`,
    `<span class="meta-chip">${escapeHtml(conversation?.channelType || summary?.channelType || 'unknown')}</span>`,
      `<span class="meta-chip">${escapeHtml(formatChannelLabel(conversation?.channelType || summary?.channelType || 'unknown'))}</span>`,
    `<span class="meta-chip">主语言 ${escapeHtml(conversation?.primaryLanguage || '--')}</span>`,
    `<span class="meta-chip">最近识别 ${escapeHtml(conversation?.lastDetectedLanguage || '--')}</span>`,
  ].join('');

  if (!state.messages.length) {
    dom.messageList.innerHTML = renderStateBlock('暂无消息', '当前会话还没有消息记录。');
  } else {
    const historyHeader = `
      <div class="message-history-bar">
        ${
          state.messagePagination.loadingMore
            ? '<div class="state-desc">正在加载更早消息...</div>'
            : state.messagePagination.cacheLimitHit
              ? '<div class="state-desc">已达到 200 条缓存上限</div>'
              : state.messagePagination.hasMore
                ? '<button class="toolbar-refresh" data-load-history type="button">加载更早消息</button>'
                : '<div class="state-desc">已无更早消息</div>'
        }
      </div>
    `;

    dom.messageList.innerHTML = state.messages
      .map((message) => {
        const isInbound = message.direction === 'IN';
        const translatedLine = isInbound
          ? message.displayContentZh || (message.translationStatus === 'failed' ? '翻译失败' : '翻译处理中')
          : message.displayContentUserLang || (message.translationStatus === 'failed' ? '翻译失败' : '翻译处理中');
        const secondLabel = isInbound
          ? '中文显示'
          : `用户语言 ${message.translatedTargetLanguage || '--'}`;

        return `
          <article class="message-card ${isInbound ? 'is-inbound' : 'is-outbound'}">
            <div class="message-meta">
              <span>${escapeHtml(isInbound ? '客户消息' : '客服回复')}</span>
              <span>${escapeHtml(formatDateTime(message.createdAt))}</span>
            </div>
            <div class="message-bubble">
              ${renderMessageLine(
                isInbound
                  ? `原文 ${message.originalLanguage || '--'}`
                  : '中文原文',
                message.originalContent || '',
              )}
              ${renderMessageLine(secondLabel, translatedLine, true)}
              <div class="message-tags">
                <span class="message-tag ${statusClass(message.translationStatus)}">翻译 ${escapeHtml(message.translationStatus || 'pending')}</span>
                <span class="message-tag ${statusClass(message.status)}">状态 ${escapeHtml(message.status || '--')}</span>
                ${message.translationProvider ? `<span class="message-tag">${escapeHtml(message.translationProvider)}</span>` : ''}
                ${
                  !isInbound && String(message.status || '').toUpperCase() === 'FAILED'
                    ? `<button class="message-tag is-failed" data-retry-message-id="${escapeHtml(message.id)}" type="button">重试</button>`
                    : ''
                }
              </div>
              ${renderAiRouterSummary(message.aiRouter)}
              ${renderAiReplySuggestion(message.aiReplySuggestion, message.id)}
              ${renderAutoReplySentBadge(message.autoReplySent || message.autoReply || message.rawPayload?.autoReply)}
              ${message.errorMessage ? `<div class="state-desc">${escapeHtml(message.errorMessage)}</div>` : ''}
            </div>
          </article>
        `;
      })
      .join('');

    dom.messageList.innerHTML = `${historyHeader}${dom.messageList.innerHTML}`;

    const loadHistoryButton = dom.messageList.querySelector('[data-load-history]');
    if (loadHistoryButton) {
      loadHistoryButton.addEventListener('click', () => actions.onLoadHistory?.());
    }

    dom.messageList.querySelectorAll('[data-retry-message-id]').forEach((button) => {
      button.addEventListener('click', () =>
        actions.onRetryMessage?.(button.getAttribute('data-retry-message-id')),
      );
    });

    dom.messageList.querySelectorAll('[data-fill-reply-message-id]').forEach((button) => {
      button.addEventListener('click', () =>
        actions.onApplySuggestion?.(button.getAttribute('data-fill-reply-message-id')),
      );
    });

    dom.messageList.querySelectorAll('[data-feedback-message-id]').forEach((button) => {
      button.addEventListener('click', () =>
        actions.onSuggestionFeedback?.(
          button.getAttribute('data-feedback-message-id'),
          button.getAttribute('data-feedback-type'),
        ),
      );
    });
  }

  dom.composerHint.textContent = `系统将根据会话语言自动翻译并走现有发送主链路。当前引擎：${conversation?.translationProvider || 'default'}`;
  
  if (state.ui.sending) {
    dom.composerStatus.textContent = '发送中';
    dom.composerStatus.className = 'composer-status sending';
    dom.composerSend.className = 'composer-send sending';
  } else if (state.ui.sendingError) {
    dom.composerStatus.textContent = `发送失败: ${state.ui.sendingError}`;
    dom.composerStatus.className = 'composer-status failed';
    dom.composerSend.className = 'composer-send failed';
  } else {
    dom.composerStatus.textContent = '待发送';
    dom.composerStatus.className = 'composer-status';
    dom.composerSend.className = 'composer-send';
  }
  
  dom.composerSend.disabled = state.ui.sending;
  dom.composerError.textContent = state.ui.sendingError || '';
}

export function renderCustomerPanel(dom, state) {
  if (!state.activeConversationId) {
    dom.customerPanel.innerHTML = renderStateBlock('暂无客户信息', '选择会话后，这里会展示客户与会话侧栏。');
    return;
  }

  if (state.ui.detailLoading && !state.customer) {
    dom.customerPanel.innerHTML = renderStateBlock('侧栏加载中', '正在同步客户语言、渠道与会话属性。', 'loading-state');
    return;
  }

  if (state.ui.detailError) {
    dom.customerPanel.innerHTML = renderStateBlock('侧栏加载失败', state.ui.detailError, 'error-state');
    return;
  }

  const customer = state.customer || {};
  const conversation = state.activeConversation || {};
  const blocks = [
    {
      title: '客户基础',
      rows: [
        ['昵称 / 显示名', customer.displayName || '未命名客户'],
        ['externalCustomerId', customer.externalCustomerId || '未记录'],
        ['渠道类型', customer.channelType || '未记录'],
        ['国家 / countryCode', customer.countryCode || '未记录'],
      ],
    },
    {
      title: '语言与翻译',
      rows: [
        ['primaryLanguage', customer.primaryLanguage || '未记录'],
        ['lastDetectedLanguage', customer.lastDetectedLanguage || '未记录'],
        ['translationProvider', customer.translationProvider || '未记录'],
        ['translationMode', customer.translationMode || '未记录'],
      ],
    },
    {
      title: '当前会话',
      rows: [
        ['conversation id', conversation.id || state.activeConversationId],
        ['status', conversation.status || '未记录'],
        ['priority', conversation.priority ?? '未记录'],
        ['storeId', conversation.storeId || '未记录'],
        ['最近活跃时间', customer.recentActiveAt ? formatDateTime(customer.recentActiveAt) : '未记录'],
      ],
    },
  ];

  dom.customerPanel.innerHTML = blocks
    .map(
      (block) => `
        <section class="sidebar-card">
          <div class="sidebar-card-title">${escapeHtml(block.title)}</div>
          <div class="sidebar-grid">
            ${block.rows
              .map(
                ([label, value]) => `
                  <div class="sidebar-item">
                    <div class="sidebar-label">${escapeHtml(label)}</div>
                    <div class="sidebar-value">${escapeHtml(value)}</div>
                  </div>
                `,
              )
              .join('')}
          </div>
        </section>
      `,
    )
    .join('');

  const knowledge = state.knowledgeSearch || { query: '', results: [], loading: false, error: '' };
  const resultItems = Array.isArray(knowledge.results) ? knowledge.results.slice(0, 5) : [];
  const resultHtml = knowledge.loading
    ? '<div class="state-desc">搜索中...</div>'
    : knowledge.error
      ? `<div class="state-desc">${escapeHtml(knowledge.error)}</div>`
      : resultItems.length
        ? `<div class="kb-result-list">${resultItems
            .map(
              (item) => `
                <div class="kb-result-item">
                  <div class="kb-result-title">${escapeHtml(item.title || item.question || 'Untitled')}</div>
                  <div class="kb-result-meta">${escapeHtml(item.knowledgeType || '--')} · ${escapeHtml(item.languageCode || '--')}</div>
                  <div class="kb-result-content">${escapeHtml(item.content || item.answer || '')}</div>
                </div>
              `,
            )
            .join('')}</div>`
        : '<div class="state-desc">输入关键词后显示前 3-5 条结果</div>';

  dom.customerPanel.innerHTML += `
    <section class="sidebar-card kb-search-card">
      <div class="sidebar-card-title">商品知识搜索</div>
      <div class="kb-search-row">
        <input id="kbSearchInput" class="kb-search-input" type="search" placeholder="输入关键词，如 jade / shipping" value="${escapeHtml(knowledge.query || '')}" />
        <button id="kbSearchBtn" class="kb-search-btn" type="button">搜索</button>
      </div>
      ${resultHtml}
    </section>
  `;
}

export function scrollMessagesToBottom(dom) {
  dom.messageList.scrollTop = dom.messageList.scrollHeight;
}