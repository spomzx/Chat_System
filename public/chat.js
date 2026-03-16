// core/public/chat.js
(() => {
  const API_BASE = window.API_BASE || window.APP_CONFIG.API_BASE;

  const API = {
    list: `${API_BASE}/conversation/list`,
    get: (id) => `${API_BASE}/conversation/${encodeURIComponent(id)}`,
    send: (id) => `${API_BASE}/message/${encodeURIComponent(id)}/send`,
    markRead: (id) => `${API_BASE}/conversation/${encodeURIComponent(id)}/read`,
    close: (id) => `${API_BASE}/conversation/${id}/close`,
    test: (id, text, channel = 'test') => `${API_BASE}/test/inbound?conversationId=${encodeURIComponent(id)}&text=${encodeURIComponent(text)}&channel=${encodeURIComponent(channel)}`,
    statsToday: `${API_BASE}/stats/today`,
    sse: `${API_BASE}/api/v1/events`,
    claim: `${API_BASE}/agent/claim`,
    release: `${API_BASE}/agent/release`,
    heartbeat: `${API_BASE}/agent/heartbeat`,
    templates: `${API_BASE}/message/templates`
  };

  const $ = (id) => document.getElementById(id);

  let els = {};

  const requiredIds = ['statsBar', 'convList', 'msgList', 'chatTitle', 'inputText', 'btnSend', 'btnRefresh', 'convSearch', 'primaryLanguage', 'lastDetectedLanguage', 'translationProvider', 'translationMode', 'conversationStatus', 'conversationPriority', 'lastActive', 'firstContact', 'lastContact'];

  let state = {
    activeConversationId: null,
    activeStoreId: null,
    storeByConvId: {},
    countryByConvId: {},
    userLanguageByConvId: {}, // 存储每个会话的用户语言
    lastRenderedMessageCount: 0,
    pollTimer: null,
    pollMs: 8000,
    isSending: false,
    heartbeatTimer: null,
    heartbeatMs: 30000, // 30秒发送一次心跳
    templates: [], // 存储模板列表

    // SSE state
    es: null,
    sseConnected: false,
    lastSseAt: 0,
    translationCheckProvider: 'auto',
    lastTranslationCheck: null,
  };

  const TRANSLATION_PROVIDER_OPTIONS = [
    { value: 'auto', label: '自动' },
    { value: 'baidu', label: '百度' },
    { value: 'google', label: 'Google' },
    { value: 'libretranslate', label: 'Libre' },
    { value: 'mymemory', label: 'MyMemory' },
  ];

  function normalizeTranslationProvider(provider) {
    const value = String(provider || '').trim().toLowerCase();
    if (!value || value === 'auto') return 'auto';
    if (value === 'baidu') return 'baidu';
    if (value === 'google') return 'google';
    if (value === 'libre' || value === 'libretranslate') return 'libretranslate';
    if (value === 'mymemory') return 'mymemory';
    return 'auto';
  }

  function translationProviderLabel(provider) {
    return TRANSLATION_PROVIDER_OPTIONS.find((item) => item.value === provider)?.label || '自动';
  }

  function nowHHMMSS() {
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  }

  function setTitle() {
    const base = '选择会话';
    if (els.chatTitle) els.chatTitle.textContent = base;
  }

  function getAuthHeaders() {
    const token = localStorage.getItem('access_token');
    if (!token) return {};
    return { Authorization: `Bearer ${token}` };
  }

  function redirectToLogin() {
    localStorage.removeItem('user');
    localStorage.removeItem('access_token');
    window.location.href = '/auth.html';
  }

  async function httpJson(url, options = {}) {
    const mergedHeaders = {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
      ...(options.headers || {}),
    };

    const resp = await fetch(url, {
      credentials: 'include',
      headers: mergedHeaders,
      ...options,
    });
    if (!resp.ok) {
      if (resp.status === 401) {
        redirectToLogin();
        throw new Error('401 Unauthorized');
      }
      const text = await resp.text().catch(() => '');
      throw new Error(`${resp.status} ${resp.statusText} ${text}`);
    }
    const ct = resp.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      try {
        return await resp.json();
      } catch (error) {
        console.error('解析JSON失败:', error);
        throw new Error('解析JSON响应失败');
      }
    }
    return resp.text();
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  // ── Safety Badge ────────────────────────────────────────────────────────────
  const SAFETY_BADGE_COLORS = {
    HUMAN_REQUIRED: '#c0392b',
    SUGGEST_ONLY: '#e67e22',
    AUTO_REPLY_BLOCKED: '#8e44ad',
    SAFE: '#27ae60',
  };

  function buildSafetyBadge(msg) {
    if (!msg || msg.type === 'OUT') return '';
    const safety = msg.rawPayload?.aiRouter?.safety;
    if (!safety || safety.decision === 'SAFE') return '';
    const decision = safety.decision || '';
    const ruleType = safety.ruleType || '';
    const color = SAFETY_BADGE_COLORS[decision] || '#7f8c8d';
    const label = decision.replace('_', ' ');
    return `<div class="safety-badge" style="margin-top:4px;display:inline-block;padding:2px 8px;border-radius:3px;background:${color};color:#fff;font-size:11px;font-weight:600;">
      ⚠ Safety: ${escapeHtml(label)}${ruleType ? ' · ' + escapeHtml(ruleType) : ''}
    </div>`;
  }
  // ───────────────────────────────────────────────────────────────────────────

  function showQuickNotice(text) {
    if (!text) return;
    const node = document.createElement('div');
    node.className = 'quick-notice';
    node.textContent = text;
    document.body.appendChild(node);

    requestAnimationFrame(() => {
      node.classList.add('show');
    });

    const clear = () => {
      node.classList.remove('show');
      setTimeout(() => node.remove(), 220);
    };

    setTimeout(clear, 1400);
  }

  // ---- render ----

  function flattenConversations(groups) {
    const items = [];
    const groupsArray = Array.isArray(groups) ? groups : [];
    for (const g of groupsArray) {
      const itemsArray = Array.isArray(g?.items) ? g.items : [];
      for (const it of itemsArray) items.push(it);
    }
    // updatedAt desc
    items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return items;
  }

  function renderConversations(groups) {
    if (!els.convList) return;

    const items = flattenConversations(groups);

    // Add search functionality
    if (els.convSearch) {
      els.convSearch.addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase();
        const filteredItems = items.filter(item => {
          const id = String(item.id || '').toLowerCase();
          const lastMessage = String(item.lastMessage?.text || '').toLowerCase();
          return id.includes(searchTerm) || lastMessage.includes(searchTerm);
        });
        renderFilteredConversations(filteredItems);
      });
    }

    renderFilteredConversations(items);
  }

  function renderFilteredConversations(items) {
    if (!els.convList) return;

    els.convList.innerHTML = items
      .map((c) => {
        const active = c.id === state.activeConversationId ? ' active' : '';
        const unread = Number(c.unreadCount || c.unread || 0);
        const badge = unread > 0 ? `<span class="badge">${unread}</span>` : '';
        const claimedBy = c.claimedBy || '';
        const lastMessage = c.lastMessage || {};
        const lastMessageText = lastMessage.text || '';
        const lastMessageTime = lastMessage.createdAt ? new Date(lastMessage.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';
        
        // Determine channel
        const channel = c.channel || c.source || 'unknown';
        const channelClass = normalizeChannel(channel);
        
        // Determine language
        const userLanguage = state.userLanguageByConvId[c.id] || 'en-US';
        const languageLabel = userLanguage.split('-')[0].toUpperCase();
        
        return `
          <div class="conv-item${active}" data-id="${escapeHtml(c.id)}" data-unread="${unread}">
            <div class="conv-top">
              <div class="conv-title-row">
                <div class="conv-title">${escapeHtml(c.id)}</div>
                <span class="conv-channel ${channelClass}">${channelLabel(channel)}</span>
                <span class="conv-language">${languageLabel}</span>
              </div>
              <div class="conv-meta">
                ${badge}
                ${claimedBy ? '<span class="claimed">已领取</span>' : ''}
              </div>
            </div>
            <div class="conv-sub">
              <div class="conv-last-message">${escapeHtml(lastMessageText)}</div>
              <div class="conv-time">${lastMessageTime}</div>
            </div>
          </div>
        `;
      })
      .join('');

    els.convList.querySelectorAll('.conv-item').forEach((node) => {
      node.addEventListener('click', async () => {
        const id = node.getAttribute('data-id');
        if (!id) return;
        const unread = Number(node.getAttribute('data-unread') || '0');
        
        // 从localStorage获取登录用户信息
        const user = localStorage.getItem('user');
        if (user) {
          try {
            const userData = JSON.parse(user);
            const agentId = userData.username;
            
            // 自动领取会话
            try {
              const result = await httpJson(API.claim, {
                method: 'POST',
                body: JSON.stringify({ agentId, conversationId: id })
              });
              // 领取成功后刷新会话列表
              if (result.ok) {
                await loadConversations({ autoPickActive: false });
                // 启动心跳
                startHeartbeat();
              }
            } catch (e) {
              console.error('自动领取会话失败:', e);
            }
          } catch (error) {
            console.error('解析用户数据失败:', error);
          }
        }
        
        state.activeConversationId = id;
        state.activeStoreId = state.storeByConvId[id] || state.activeStoreId;
        state.lastRenderedMessageCount = 0;
        await loadActiveConversation(true).catch(console.error);

        if (unread > 0) {
          node.setAttribute('data-unread', '0');
          const badgeNode = node.querySelector('.badge');
          if (badgeNode) badgeNode.remove();
          try {
            await httpJson(API.markRead(id), { method: 'POST' });
            await loadConversations({ autoPickActive: false });
          } catch (error) {
            console.error('自动标记已读失败:', error);
          }
        }

        setTitle();
        updateCustomerInfo(id);
        updateRecentOrders(id);
        loadCoupons(id);
      });
    });
  }

  // 检测文本语言（东南亚优先）
  function detectLanguage(text) {
    const raw = String(text || '').trim();
    if (!raw) return 'en-US';
    const lower = raw.toLowerCase();

    if (/[\u4e00-\u9fff]/.test(raw)) return 'zh-CN';
    if (/[\u0e00-\u0e7f]/.test(raw)) return 'th-TH';
    if (/[\u0e80-\u0eff]/.test(raw)) return 'lo-LA';
    if (/[\u1780-\u17ff]/.test(raw)) return 'km-KH';
    if (/[\u1000-\u109f]/.test(raw)) return 'my-MM';
    if (/[ăâđêôơưĂÂĐÊÔƠƯ]/.test(raw)) return 'vi-VN';

    const keywordGroups = [
      { lang: 'id-ID', words: ['saya', 'kamu', 'dengan', 'tidak', 'untuk', 'yang', 'apa', 'berapa', 'terima kasih'] },
      { lang: 'ms-MY', words: ['saya', 'awak', 'anda', 'tidak', 'untuk', 'yang', 'apa', 'berapa', 'terima kasih'] },
      { lang: 'tl-PH', words: ['ako', 'ikaw', 'siya', 'kami', 'tayo', 'salamat', 'magkano', 'kumusta', 'paano'] },
      { lang: 'vi-VN', words: ['xin chào', 'cảm ơn', 'bao nhiêu', 'không', 'tôi', 'bạn'] },
    ];

    const scoreByLang = {};
    for (const group of keywordGroups) {
      const score = group.words.filter((word) => lower.includes(word)).length;
      if (score > 0) scoreByLang[group.lang] = score;
    }

    let bestLang = 'en-US';
    let bestScore = 0;
    for (const [lang, score] of Object.entries(scoreByLang)) {
      if (score > bestScore) {
        bestLang = lang;
        bestScore = score;
      }
    }
    return bestLang;
  }

  function inferConversationLanguage(messages = []) {
    const seaPriority = ['th-TH', 'vi-VN', 'id-ID', 'ms-MY', 'tl-PH', 'my-MM', 'km-KH', 'lo-LA'];
    const scores = {};

    const inboundMessages = messages
      .filter((msg) => msg && msg.type === 'IN' && msg.text)
      .slice(-12);

    for (const msg of inboundMessages) {
      const lang = detectLanguage(msg.text);
      scores[lang] = (scores[lang] || 0) + 1;
    }

    for (const lang of seaPriority) {
      if (scores[lang]) return lang;
    }

    let bestLang = 'en-US';
    let bestScore = 0;
    for (const [lang, score] of Object.entries(scores)) {
      if (score > bestScore) {
        bestLang = lang;
        bestScore = score;
      }
    }
    return bestLang;
  }

  function detectLatestInboundLanguage(messages = []) {
    const inboundMessages = messages
      .filter((msg) => msg && msg.type === 'IN' && msg.text)
      .slice()
      .reverse();

    for (const msg of inboundMessages) {
      const lang = detectLanguage(msg.text);
      if (lang) return lang;
    }

    return null;
  }

  // 翻译API配置（前端不应包含密钥，统一通过后端代理）
  const translationConfig = {
    backend: {
      endpoint: `${API_BASE}/translation/translate` // 后端翻译服务
    }
  };

  // 翻译缓存
  const translationCache = new Map();
  const TRANSLATION_CACHE_VERSION = 'v2';

  function normalizeTranslatedText(text, sourceLanguage, targetLanguage) {
    let output = String(text || '').trim();
    if (!output) return output;

    if (sourceLanguage === 'th-TH' && targetLanguage === 'zh-CN') {
      output = output
        .replaceAll('白歌在这里。', '白鸽在这里。')
        .replaceAll('白歌在这里', '白鸽在这里')
        .replaceAll('一张白卡来了。', '白鸽在这里。')
        .replaceAll('一张白卡来了', '白鸽在这里');
    }

    return output;
  }

  async function translate(text, targetLanguage = 'zh-CN', sourceLanguage = 'auto', provider = 'auto') {
    const source = sourceLanguage || 'auto';
    const target = targetLanguage || 'zh-CN';
    const currentProvider = normalizeTranslationProvider(provider);
    const sourceHint = source === 'auto' ? detectLanguage(text) : source;
    if (sourceHint === target) return text;

    const cacheKey = `${TRANSLATION_CACHE_VERSION}_${currentProvider}_${sourceHint}_${target}_${text}`;
    if (translationCache.has(cacheKey)) {
      return translationCache.get(cacheKey);
    }

    const translated = await translateWithBackend(text, target, sourceHint, currentProvider);
    if (translated) {
      const normalized = normalizeTranslatedText(translated, sourceHint, target);
      translationCache.set(cacheKey, normalized);
      return normalized;
    }

    return text;
  }

  // 前端不再直连第三方翻译服务，统一通过后端代理

  // 使用后端翻译服务
  async function translateWithBackend(text, targetLanguage, sourceLanguage = 'auto', provider = 'auto') {
    try {
      const normalizedProvider = normalizeTranslationProvider(provider);
      const providerQuery = `&provider=${encodeURIComponent(normalizedProvider)}`;
      const url = `${translationConfig.backend.endpoint}?text=${encodeURIComponent(text)}&target=${encodeURIComponent(targetLanguage)}&source=${encodeURIComponent(sourceLanguage)}${providerQuery}`;
      console.log('翻译API URL:', url);
      
      const response = await fetch(url);
      console.log('翻译服务响应状态:', response.status);
      
      if (!response.ok) {
        throw new Error(`后端翻译服务错误: ${response.status}`);
      }
      
      const data = await response.json();
      console.log('翻译服务响应数据:', data);
      
      if (data.translatedText) {
        console.log('翻译结果:', data.translatedText);
        return data.translatedText;
      } else {
        console.error('翻译服务返回格式错误:', data);
      }
    } catch (error) {
      console.error('后端翻译服务失败:', error);
    }
    return null;
  }

  // 不再需要前端签名逻辑（已迁移到后端）

  async function renderMessages(conv) {
    if (!els.msgList) return;

    const msgs = conv?.messages || [];
    setTitle();

    // 如果数量不变就不重绘（避免闪）
    if (msgs.length === state.lastRenderedMessageCount) return;

    // 获取当前会话的用户语言
    const conversationId = conv?.id;
    let userLanguage = state.userLanguageByConvId[conversationId] || 'en-US'; // 默认英文

    // 支持的语言列表
    const supportedLanguages = [
      { code: 'zh-CN', name: '中文' },
      { code: 'en-US', name: 'English' },
      { code: 'th-TH', name: 'ไทย' },
      { code: 'ms-MY', name: 'Bahasa Melayu' },
      { code: 'vi-VN', name: 'Tiếng Việt' },
      { code: 'tl-PH', name: 'Filipino' }
    ];

    // 根据语言代码获取语言名称
    function getLanguageName(languageCode) {
      const language = supportedLanguages.find(lang => lang.code === languageCode);
      return language ? language.name : languageCode;
    }

    // 异步渲染消息，处理翻译
    const recentTranslateStartIndex = Math.max(0, msgs.length - 12);
    const messageElements = await Promise.all(msgs.map(async (m, index) => {
      const type = m.type || '';
      const channel = m.channel || '';
      const createdAt = m.createdAt || '';
      const status = m.status || '';
      const rawText = m.text || '';
      const isOutgoing = type === 'OUT';
      const msgClass = isOutgoing ? 'msg out' : 'msg in';
      const statusText = status === 'delivered' ? '已送达' : status === 'pending' ? '发送中' : status === 'failed' ? '发送失败' : '';
      const statusClass = status === 'pending' ? 'sending' : status === 'delivered' ? 'sent' : status === 'failed' ? 'failed' : '';
      const time = createdAt ? new Date(createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';
      
      // 处理消息文本，OUT消息保留HTML，IN消息转义HTML
      const text = isOutgoing ? rawText : escapeHtml(rawText);
      
      // 为消息添加翻译
      let translationsHtml = '';
      let sourceLanguage = 'auto';
      let targetLanguage = 'zh-CN';
      
      try {
        const shouldTranslate = index >= recentTranslateStartIndex;
        if (!shouldTranslate) {
          return `
        <div class="${msgClass}">
          <div class="msg-text">${text}</div>
          ${translationsHtml}
          <div class="msg-meta">
            <span>${time}</span>
            ${statusText ? `<span class="msg-status ${statusClass}">${statusText}</span>` : ''}
          </div>
        </div>
      `;
        }

        console.log('处理消息翻译:', rawText, '类型:', isOutgoing ? 'OUT' : 'IN');
        if (!isOutgoing) { // 用户发送的消息，翻译成中文
          console.log('翻译用户消息到中文:', rawText);
          sourceLanguage = detectLanguage(rawText);
          targetLanguage = 'zh-CN';
          const chineseTranslation = await translate(rawText, targetLanguage, sourceLanguage);
          console.log('中文翻译结果:', chineseTranslation);
          if (chineseTranslation && chineseTranslation !== rawText) { // 只有当翻译结果与原文不同时才显示
            translationsHtml = `
              <div class="msg-translation">
                <span class="msg-translation-label">中文译文</span>
                ${chineseTranslation}
              </div>
            `;
            console.log('添加翻译HTML:', translationsHtml);
          }
        } else {
          // 客服自己发送的消息，翻译成用户语言
          sourceLanguage = detectLanguage(rawText);
          targetLanguage = userLanguage;
          const userLanguageTranslation = await translate(rawText, targetLanguage, sourceLanguage);
          console.log('客服消息用户语言翻译结果:', userLanguageTranslation);
          if (userLanguageTranslation && userLanguageTranslation !== rawText) {
            translationsHtml = `
              <div class="msg-translation">
                <span class="msg-translation-label">${getLanguageName(targetLanguage)}译文</span>
                ${userLanguageTranslation}
              </div>
            `;
            console.log('添加翻译HTML:', translationsHtml);
          }
        }
      } catch (error) {
        console.error('翻译消息失败:', error);
        // 翻译失败时不显示任何内容，避免干扰用户
      }
      
      return `
        <div class="${msgClass}">
          <div class="msg-header">
            <span class="msg-language">${getLanguageName(sourceLanguage)}</span>
            <span class="msg-translation-provider">${translationProviderLabel(state.translationCheckProvider)}</span>
          </div>
          <div class="msg-text">${text}</div>
          ${translationsHtml}
          ${buildSafetyBadge(m)}
          <div class="msg-meta">
            <span>${time}</span>
            ${statusText ? `<span class="msg-status ${statusClass}">${statusText}</span>` : ''}
          </div>
        </div>
      `;
    }));

    els.msgList.innerHTML = messageElements.join('');
    state.lastRenderedMessageCount = msgs.length;
    els.msgList.scrollTop = els.msgList.scrollHeight;
  }

  // ---- data load ----



  async function loadConversations({ autoPickActive = true } = {}) {
    try {
      console.log('开始加载会话列表...');
      console.log('API.list URL:', API.list);
      const data = await httpJson(API.list);
      console.log('会话列表数据类型:', typeof data);
      console.log('会话列表数据:', data);

      // 处理后端返回的数据格式
      let groups = {};
      if (data && typeof data === 'object') {
        // 检查后端返回的数据结构，确保正确获取groups
        if (data.groups) {
          groups = data.groups;
        } else if (data.items) {
          // 如果后端返回的是items数组，重新组织为groups格式
          const claimedItems = data.items.filter(item => item.claimedBy);
          const unclaimedItems = data.items.filter(item => !item.claimedBy);
          groups = {
            claimed: claimedItems,
            unclaimed: unclaimedItems
          };
        }
        console.log('groups数据:', groups);
      } else {
        console.error('会话列表数据不是一个对象:', data);
        // 如果数据不是对象，创建一个默认的空对象
        groups = {};
      }
      const groupsArray = [
        { name: 'claimed', items: groups.claimed || [] },
        { name: 'unclaimed', items: groups.unclaimed || [] }
      ];
      console.log('groupsArray数据:', groupsArray);

      // build convId -> storeId map (so outbound send uses the correct store)
      const items = flattenConversations(groupsArray);
      console.log('扁平化后的会话:', items);
      
      state.storeByConvId = {};
      state.countryByConvId = {};
      for (const it of items) {
        if (it && it.id) state.storeByConvId[it.id] = it.storeId || it.store_id || null;
        if (it && it.id) state.countryByConvId[it.id] = it.countrySource || it.country_source || null;
      }
      if (state.activeConversationId) {
        state.activeStoreId = state.storeByConvId[state.activeConversationId] || state.activeStoreId;
      }

      renderConversations(groupsArray);

      // ✅ 关键：如果还没选会话，就自动选最新一个（解决“刷新一次才出现”）
      if (autoPickActive && !state.activeConversationId) {
        if (items.length > 0) {
          state.activeConversationId = items[0].id;
          state.activeStoreId = state.storeByConvId[state.activeConversationId] || state.activeStoreId;
          state.lastRenderedMessageCount = 0;
          await loadActiveConversation(true);
          updateCustomerInfo(state.activeConversationId);
          updateRecentOrders(state.activeConversationId);
          loadCoupons(state.activeConversationId);
        } else {
          setTitle('no-conv');
        }
      }
    } catch (error) {
      console.error('加载会话列表失败:', error);
      setTitle('加载失败');
    }
  }

  async function loadActiveConversation(force = false) {
    const id = state.activeConversationId;

    if (!id) {
      setTitle('no-conv');
      await renderSatisfactionPanel(null);
      return;
    }

    const conv = await httpJson(API.get(id));
    if (conv?.storeId) state.storeByConvId[id] = conv.storeId;
    if (conv?.countrySource) state.countryByConvId[id] = conv.countrySource;
    if (!force && conv?.messages?.length === state.lastRenderedMessageCount) {
      setTitle(`msgs=${conv.messages.length}`);
      await renderSatisfactionPanel(conv);
      return;
    }
    
    // 检测用户语言并存储（东南亚语言优先）
    let userLanguage = 'en-US';
    if (conv?.messages) {
      userLanguage = detectLatestInboundLanguage(conv.messages) || inferConversationLanguage(conv.messages);
    }
    state.userLanguageByConvId[id] = userLanguage;
    console.log('检测到用户语言:', userLanguage, '会话ID:', id);
    
    await renderMessages(conv);
    await renderSatisfactionPanel(conv);
  }

  // ---- template functions ----

  async function loadTemplates() {
    try {
      const templates = await httpJson(API.templates);
      state.templates = templates;
    } catch (e) {
      console.error('加载模板列表失败:', e);
    }
  }

  function handleInput(event) {
    const input = event.target;
    const text = input.textContent || '';

    state.lastTranslationCheck = null;
    if (els.translationCheckResult) {
      els.translationCheckResult.style.display = 'none';
      els.translationCheckResult.innerHTML = '';
    }
    
    // 当输入内容不为空时，显示匹配的模板建议
    if (text.trim()) {
      const query = text.toLowerCase();
      const filteredTemplates = state.templates.filter(template => 
        template.name.toLowerCase().includes(query) ||
        template.content.toLowerCase().includes(query)
      );
      
      if (filteredTemplates.length > 0) {
        showTemplateSuggestions(filteredTemplates);
      } else {
        hideTemplateSuggestions();
      }
    } else {
      hideTemplateSuggestions();
    }
  }

  function showTemplateSuggestions(templates) {
    if (!els.templateSuggestions) return;
    
    els.templateSuggestions.innerHTML = templates.map(template => `
      <div class="template-suggestion-item" data-template-id="${template.id}">
        <div style="font-weight: 500; margin-bottom: 4px;">${template.name}</div>
        <div style="font-size: 12px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${template.content}</div>
      </div>
    `).join('');
    
    els.templateSuggestions.style.display = 'block';
    
    // 添加点击事件监听器
    els.templateSuggestions.querySelectorAll('.template-suggestion-item').forEach(item => {
      item.addEventListener('click', () => {
        const templateId = item.getAttribute('data-template-id');
        const template = state.templates.find(t => t.id === templateId);
        if (template && els.inputText) {
          els.inputText.innerHTML = template.content;
          hideTemplateSuggestions();
          els.inputText.focus();
        }
      });
    });
    
    // 添加键盘事件监听器
    let activeIndex = 0;
    const items = els.templateSuggestions.querySelectorAll('.template-suggestion-item');
    
    // 初始化第一个项为激活状态
    if (items.length > 0) {
      items[activeIndex].style.backgroundColor = '#f1f5f9';
    }
    
    // 处理键盘事件
    els.inputText?.addEventListener('keydown', (e) => {
      if (!els.templateSuggestions || els.templateSuggestions.style.display === 'none') return;
      
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          if (activeIndex < items.length - 1) {
            items[activeIndex].style.backgroundColor = '';
            activeIndex++;
            items[activeIndex].style.backgroundColor = '#f1f5f9';
            items[activeIndex].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (activeIndex > 0) {
            items[activeIndex].style.backgroundColor = '';
            activeIndex--;
            items[activeIndex].style.backgroundColor = '#f1f5f9';
            items[activeIndex].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          break;
        case 'Enter':
          e.preventDefault();
          if (activeIndex >= 0 && activeIndex < items.length) {
            items[activeIndex].click();
          }
          break;
        case 'Escape':
          hideTemplateSuggestions();
          break;
      }
    });
  }

  function hideTemplateSuggestions() {
    if (els.templateSuggestions) {
      els.templateSuggestions.style.display = 'none';
    }
  }

  function addOptimisticOutgoingMessage(text) {
    if (!els.msgList) {
      return {
        setText: () => {},
        setStatus: () => {},
        setFailed: () => {},
        remove: () => {},
      };
    }

    const container = document.createElement('div');
    container.className = 'msg out';
    container.innerHTML = `
      <div class="msg-header">
        <span class="msg-language">中文</span>
        <span class="msg-translation-provider">${translationProviderLabel(state.translationCheckProvider)}</span>
      </div>
      <div class="msg-text"></div>
      <div class="msg-meta">
        <span>${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
        <span class="msg-status sending">发送中</span>
      </div>
    `;

    const textNode = container.querySelector('.msg-text');
    const statusNode = container.querySelector('.msg-status');

    if (textNode) textNode.textContent = text;

    els.msgList.appendChild(container);
    els.msgList.scrollTop = els.msgList.scrollHeight;

    return {
      setText(nextText) {
        if (textNode) textNode.textContent = nextText;
      },
      setStatus(nextStatus) {
        if (statusNode) {
          statusNode.textContent = nextStatus;
          statusNode.className = 'msg-status sent';
        }
      },
      setFailed() {
        if (statusNode) {
          statusNode.textContent = '发送失败';
          statusNode.className = 'msg-status failed';
        }
      },
      remove() {
        container.remove();
      },
    };
  }

  // ---- actions ----

  async function sendMessage(customText = null, options = {}) {
    if (state.isSending) return;
    const id = state.activeConversationId;
    if (!id) return alert('请先点左侧会话');

    const rawText = typeof customText === 'string'
      ? customText.trim()
      : (els.inputText?.textContent || '').trim();
    const text = rawText;
    if (!text) return;

    const skipTranslate = Boolean(options?.skipTranslate);

    // 发送前实时获取当前会话接收语言（避免使用过期缓存）
    let inboundLanguage = state.userLanguageByConvId[id] || 'en-US';
    try {
      const convLatest = await httpJson(API.get(id));
      const detected = detectLatestInboundLanguage(convLatest?.messages || []) || inferConversationLanguage(convLatest?.messages || []);
      if (detected) {
        inboundLanguage = detected;
        state.userLanguageByConvId[id] = detected;
      }
    } catch (error) {
      console.warn('发送前刷新会话语言失败，使用缓存语言:', error);
    }
    console.log('当前会话接收语言:', inboundLanguage);

    // 检查发送内容语言
    const sourceLanguage = detectLanguage(text);
    let messageText = text;

    const optimisticMessage = addOptimisticOutgoingMessage(text);
    
    // 发送时自动翻译到“当前会话接收消息语言”
    if (!skipTranslate && sourceLanguage !== inboundLanguage) {
      try {
        optimisticMessage.setStatus('翻译中');
        const currentProvider = normalizeTranslationProvider(state.translationCheckProvider);
        let translatedText = '';

        const checked = state.lastTranslationCheck;
        const canUseCheckedResult = Boolean(
          checked
          && checked.conversationId === id
          && checked.provider === currentProvider
          && checked.sourceLanguage === sourceLanguage
          && checked.targetLanguage === inboundLanguage
          && String(checked.originalText || '').trim() === text.trim()
          && String(checked.translatedText || '').trim(),
        );

        if (canUseCheckedResult) {
          translatedText = String(checked.translatedText || '').trim();
          optimisticMessage.setStatus('发送中');
          console.log('复用翻译检查结果发送:', sourceLanguage, '->', inboundLanguage, text, '->', translatedText, 'provider:', currentProvider);
        } else {
          translatedText = await translate(text, inboundLanguage, sourceLanguage, currentProvider);
          optimisticMessage.setStatus('发送中');
          console.log('自动翻译到会话接收语言:', sourceLanguage, '->', inboundLanguage, text, '->', translatedText, 'provider:', currentProvider);
        }

        if (!translatedText || translatedText.trim() === text.trim()) {
          optimisticMessage.setFailed();
          alert(`未获取到有效翻译结果（目标语言: ${languageLabel(inboundLanguage)}），消息未发送。`);
          return;
        }

        messageText = translatedText;
        optimisticMessage.setText(messageText);
      } catch (error) {
        optimisticMessage.setFailed();
        console.error('翻译失败:', error);
        alert('翻译失败，请重试');
        return;
      }
    }

    state.isSending = true;
    try {
      const storeId = state.activeStoreId || state.storeByConvId[id] || 'unknown_store';
      const body = { text: messageText, storeId };
      await httpJson(API.send(id), { method: 'POST', body: JSON.stringify(body) });

      if (typeof customText !== 'string' && els.inputText) els.inputText.innerHTML = '';
      if (els.translationCheckResult) {
        els.translationCheckResult.style.display = 'none';
        els.translationCheckResult.innerHTML = '';
      }

      // 这里也刷新一次，防止你后端没发 updated 事件时 UI 卡住
      await loadConversations({ autoPickActive: false });
      await loadActiveConversation(true);
    } catch (e) {
      optimisticMessage.setFailed();
      console.error(e);
      alert(String(e?.message || e));
    } finally {
      optimisticMessage.remove();
      state.isSending = false;
    }
  }

  function languageLabel(code) {
    const labels = {
      'zh-CN': '中文',
      'en-US': '英语',
      'th-TH': '泰语',
      'vi-VN': '越南语',
      'id-ID': '印尼语',
      'ms-MY': '马来语',
      'tl-PH': '菲律宾语',
      'my-MM': '缅甸语',
      'km-KH': '高棉语',
      'lo-LA': '老挝语',
    };
    return labels[code] || code;
  }

  async function checkCurrentInputTranslation() {
    const text = (els.inputText?.textContent || '').trim();
    if (!text) {
      alert('请先在输入框输入内容');
      return;
    }

    const id = state.activeConversationId;
    const source = detectLanguage(text);
    const conversationLanguage = (id && state.userLanguageByConvId[id]) || 'en-US';
    const target = source === 'zh-CN' ? conversationLanguage : 'zh-CN';
    const currentProvider = normalizeTranslationProvider(state.translationCheckProvider);

    const translated = await translate(text, target, source, currentProvider);

    if (els.translationCheckResult) {
      els.translationCheckResult.style.display = 'block';

      state.lastTranslationCheck = {
        conversationId: id || null,
        provider: currentProvider,
        originalText: text,
        sourceLanguage: source,
        targetLanguage: target,
        translatedText: translated || text,
        checkedAt: Date.now(),
      };

      els.translationCheckResult.innerHTML = `
        <div><strong>源语言:</strong> <span>${escapeHtml(languageLabel(source))}</span></div>
        <div><strong>目标语言:</strong> <span>${escapeHtml(languageLabel(target))}</span></div>
        <div><strong>当前服务:</strong> <span style="color:#3b82f6; font-weight:600;">${escapeHtml(translationProviderLabel(currentProvider))}</span></div>
        <div><strong>翻译结果:</strong> <span>${escapeHtml(translated || text)}</span></div>
      `;
    }
  }

  async function mockIncomingMessage() {
    const id = state.activeConversationId;
    if (!id) return alert('请先点左侧会话');

    try {
      // 调用测试接口创建接收消息（使用英文消息测试翻译）
      const response = await fetch(API.test(id, 'Hello, how are you? I need help with my order.'));
      const result = await response.json();
      
      if (result.ok) {
        // 刷新会话，显示新消息
        await loadActiveConversation(true);
        alert('模拟接收消息成功！');
      } else {
        alert('模拟接收消息失败: ' + (result.reason || '未知错误'));
      }
    } catch (e) {
      console.error(e);
      alert(String(e?.message || e));
    }
  }

  async function markRead() {
    const id = state.activeConversationId;
    if (!id) return;
    await httpJson(API.markRead(id), { method: 'POST' });
    await loadConversations({ autoPickActive: false });
    await loadActiveConversation(true);
  }

  async function releaseConversation() {
    const id = state.activeConversationId;
    if (!id) return alert('请先选择一个会话');
    
    // 从localStorage获取登录用户信息
    const user = localStorage.getItem('user');
    if (!user) return alert('请先登录');
    
    try {
      const userData = JSON.parse(user);
      const agentId = userData.username;

      const result = await httpJson(API.release, { 
        method: 'POST', 
        body: JSON.stringify({ agentId, conversationId: id }) 
      });
      
      if (result.ok) {
        // 停止心跳
        stopHeartbeat();
        await loadConversations({ autoPickActive: false });
        await loadActiveConversation(true);
      } else {
        alert('会话释放失败: ' + (result.reason || '未知错误'));
      }
    } catch (e) {
      console.error(e);
      alert('释放会话时发生错误');
    }
  }

  async function closeConversation() {
    const id = state.activeConversationId;
    if (!id) return alert('请先选择一个会话');
    
    console.log('开始关闭会话流程，会话ID:', id);
    
    // 从localStorage获取登录用户信息
    const user = localStorage.getItem('user');
    console.log('获取到的用户数据:', user);
    
    if (!user) {
      console.error('未登录，无法关闭会话');
      return alert('请先登录');
    }
    
    try {
      const userData = JSON.parse(user);
      console.log('解析后的用户数据:', userData);
      
      const agentId = userData.username;
      console.log('获取到的agentId:', agentId);

      if (!agentId) {
        console.error('无法获取用户信息，请重新登录');
        alert('无法获取用户信息，请重新登录');
        return;
      }

      console.log('开始关闭会话:', id, 'agentId:', agentId);
      console.log('API.close URL:', API.close(id));
      
      const result = await httpJson(API.close(id), { 
        method: 'POST', 
        body: JSON.stringify({ agentId }) 
      });
      
      console.log('关闭会话响应:', result);
      
      if (result.ok) {
        console.log('会话关闭成功');
        // 停止心跳
        stopHeartbeat();
        // 清除会话相关数据
        delete state.userLanguageByConvId[id];
        delete state.storeByConvId[id];
        delete state.countryByConvId[id];
        // 重置活动会话
        state.activeConversationId = null;
        state.activeStoreId = null;
        state.lastRenderedMessageCount = 0;
        // 刷新会话列表
        await loadConversations({ autoPickActive: true });
      } else {
        console.error('会话关闭失败:', result.reason || '未知错误');
        alert('会话关闭失败: ' + (result.reason || '您不是该会话的持有人'));
      }
    } catch (e) {
      console.error('关闭会话错误:', e);
      alert('关闭会话时发生错误: ' + (e.message || e));
    }
  }

  async function sendHeartbeat() {
    const id = state.activeConversationId;
    if (!id) return;
    
    // 从localStorage获取登录用户信息
    const user = localStorage.getItem('user');
    if (!user) return;
    
    try {
      const userData = JSON.parse(user);
      const agentId = userData.username;

      await httpJson(API.heartbeat, {
        method: 'POST',
        body: JSON.stringify({ agentId, conversationId: id })
      });
    } catch (e) {
      console.error('发送心跳失败:', e);
    }
  }

  function startHeartbeat() {
    if (state.heartbeatTimer) return;
    
    state.heartbeatTimer = setInterval(sendHeartbeat, state.heartbeatMs);
  }

  function stopHeartbeat() {
    if (!state.heartbeatTimer) return;
    
    clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = null;
  }

  // ---- stats ----

  async function loadTodayStats() {
    try {
      const s = await httpJson(API.statsToday);
      renderStats(s);
    } catch {}
  }

  function renderStats(s) {
    // 显示在顶部的渠道统计
    if (els.channelStats) {
      const u = s.uniqueBySource || {};
      const total = s.totalUnique ?? 0;
      
      // 显示总访问量和TikTok渠道
      const channelData = [];
      if (total > 0) {
        channelData.push(['Total', total]);
      }
      // 如果有TikTok访问量，也显示出来
      if (u.tiktok > 0) {
        channelData.push(['TikTok', u.tiktok]);
      }
      
      // 如果没有访问量，不显示统计区域
      if (channelData.length === 0) {
        els.channelStats.style.display = 'none';
      } else {
        els.channelStats.style.display = 'block';
        els.channelStats.innerHTML = `
          <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center;">
            <span style="font-weight: 500; color: #334155;">访问量:</span>
            ${channelData.map(([k, v]) => `<span style="background: #e2e8f0; color: #334155; padding: 4px 12px; border-radius: 999px; font-size: 14px;">${k}: ${v}</span>`).join('')}
          </div>
        `;
      }
    }
    
    // 清空原来的statsBar
    if (els.statsBar) {
      els.statsBar.innerHTML = '';
    }
  }

  // ---- polling fallback (only when SSE broken) ----

   function startPollingFallback() {
    if (state.pollTimer) return;
    console.warn('[chat.js] SSE 似乎已断开，启动轮询兜底...');
    state.pollTimer = setInterval(async () => {
      try {
        await loadConversations({ autoPickActive: true });
        await loadActiveConversation(false);
      } catch (e) {
        console.error(e);
      }
    }, state.pollMs);
  }

  function stopPollingFallback() {
    if (!state.pollTimer) return;
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  } 

  // ---- SSE ----

  function normalizeSsePayload(raw) {
    // Nest 有时会包一层 { data: ... }
    const data = raw?.data ?? raw;
    return data;
  }

  function startSSE() {
    try {
      if (state.es) state.es.close();

      const es = new EventSource(API.sse);
      state.es = es;

      es.onopen = () => {
        state.sseConnected = true;
        state.lastSseAt = Date.now();
        stopPollingFallback();
        console.log('[SSE] 已连接');
        // 设置实时链接状态为绿色
        const liveDot = document.getElementById('liveDot');
        if (liveDot) {
          liveDot.setAttribute('data-status', 'on');
        }
        setTitle();
      };

      es.onmessage = async (ev) => {
        state.lastSseAt = Date.now();

        let payload = null;
        try {
          payload = JSON.parse(ev.data);
        } catch {
          // 非 JSON 就忽略
          return;
        }
        payload = normalizeSsePayload(payload);

        // ping 不做任何事
        if (payload?.type === 'ping') return;

        // ✅ 收到事件就刷新（实时）
        if (payload?.type === 'message.new' || payload?.type === 'message.updated') {
          await loadConversations({ autoPickActive: true });

          // 如果当前正在看这个会话，强制刷新消息
          if (state.activeConversationId && payload.conversationId === state.activeConversationId) {
            await loadActiveConversation(true);
          }
          return;
        }

        if (payload?.type === 'stats.updated') {
          await loadTodayStats();
          return;
        }

        // 其他事件先保守处理：刷新列表
        await loadConversations({ autoPickActive: true });
      };

      es.onerror = () => {
        // 浏览器会自动重连，但这里你要更新状态
        if (state.sseConnected) console.warn('[SSE] 错误，浏览器将重试...');
        state.sseConnected = false;
        // 设置实时链接状态为灰色
        const liveDot = document.getElementById('liveDot');
        if (liveDot) {
          liveDot.setAttribute('data-status', 'off');
        }
        setTitle();

        // 如果 SSE 5 秒都没恢复，就启用轮询兜底
        setTimeout(() => {
          const silentMs = Date.now() - (state.lastSseAt || 0);
          if (!state.sseConnected && silentMs > 5000) startPollingFallback();
        }, 5200);
      };
    } catch (e) {
      console.error('[SSE] 启动失败', e);
      state.sseConnected = false;
      // 设置实时链接状态为灰色
      const liveDot = document.getElementById('liveDot');
      if (liveDot) {
        liveDot.setAttribute('data-status', 'off');
      }
      startPollingFallback();
    }
  }

  // ---- 右侧信息面板 ----

  function getSatisfactionLevel(score) {
    if (score >= 85) return { key: 'high', label: '满意' };
    if (score >= 65) return { key: 'medium', label: '一般' };
    return { key: 'low', label: '不满意' };
  }

  function normalizeChannel(channel) {
    const raw = String(channel || '').trim().toLowerCase();
    if (!raw) return 'unknown';
    if (raw.includes('tiktok')) return 'tiktok';
    if (raw.includes('shopify')) return 'shopify';
    if (raw.includes('facebook') || raw === 'fb') return 'facebook';
    if (raw.includes('instagram') || raw === 'ig') return 'instagram';
    if (raw.includes('whatsapp') || raw === 'wa') return 'whatsapp';
    if (raw.includes('shopee')) return 'shopee';
    if (raw.includes('lazada')) return 'lazada';
    if (raw.includes('google')) return 'google';
    return raw;
  }

  function channelLabel(channel) {
    const key = normalizeChannel(channel);
    const labels = {
      tiktok: 'TikTok',
      shopify: 'Shopify',
      facebook: 'Facebook',
      instagram: 'Instagram',
      whatsapp: 'WhatsApp',
      shopee: 'Shopee',
      lazada: 'Lazada',
      google: 'Google',
      unknown: '未知',
    };
    return labels[key] || key;
  }

  function classifyLogisticsStatus(status) {
    const value = String(status || '').trim().toLowerCase();
    if (!value || value === '--') return 'neutral';

    const positiveHints = ['delivered', 'signed', 'completed', 'success', 'finish'];
    const negativeHints = ['exception', 'failed', 'cancel', 'returned', 'reject', 'lost', 'refund'];

    if (positiveHints.some((hint) => value.includes(hint))) return 'positive';
    if (negativeHints.some((hint) => value.includes(hint))) return 'negative';
    return 'neutral';
  }

  async function inferSatisfaction(conv) {
    const conversationId = conv?.id || state.activeConversationId;
    const storeId = state.storeByConvId[conversationId] || conv?.storeId || state.activeStoreId;

    if (!storeId) {
      return {
        score: null,
        level: { key: 'medium', label: '暂无' },
        sampleSize: 0,
        dataSource: '渠道订单物流状态（缺少店铺信息）',
        sourceChannel: 'unknown',
        sourceCountry: String(conv?.countrySource || state.countryByConvId[conversationId] || '未知'),
        channelEvidence: '无',
        metricSummary: '无可用渠道订单数据',
        lastUpdatedAt: Date.now(),
      };
    }

    const orderListRaw = await httpJson(`${API_BASE}/api/orders?storeId=${encodeURIComponent(String(storeId))}&limit=80`);
    const orderList = Array.isArray(orderListRaw) ? orderListRaw : [];

    if (!orderList.length) {
      return {
        score: null,
        level: { key: 'medium', label: '暂无' },
        sampleSize: 0,
        dataSource: '渠道订单物流状态（最近80条）',
        sourceChannel: 'unknown',
        sourceCountry: String(conv?.countrySource || state.countryByConvId[conversationId] || '未知'),
        channelEvidence: '无',
        metricSummary: '暂无渠道订单物流数据',
        lastUpdatedAt: Date.now(),
      };
    }

    const channelCounts = {};
    for (const order of orderList) {
      const key = normalizeChannel(order?.logisticsChannel || order?.shippingInfo?.channel || 'unknown');
      channelCounts[key] = (channelCounts[key] || 0) + 1;
    }

    let dominantChannel = 'unknown';
    let dominantCount = 0;
    for (const [channel, count] of Object.entries(channelCounts)) {
      if (Number(count) > dominantCount) {
        dominantChannel = channel;
        dominantCount = Number(count);
      }
    }

    const scopedOrders = orderList.filter((order) => {
      const key = normalizeChannel(order?.logisticsChannel || order?.shippingInfo?.channel || 'unknown');
      return key === dominantChannel;
    });

    const scoringOrders = scopedOrders.length ? scopedOrders : orderList;
    let positive = 0;
    let neutral = 0;
    let negative = 0;

    for (const order of scoringOrders) {
      const status = order?.logisticsStatus || order?.latestStatus || order?.orderStatus || order?.status || '--';
      const bucket = classifyLogisticsStatus(status);
      if (bucket === 'positive') positive += 1;
      else if (bucket === 'negative') negative += 1;
      else neutral += 1;
    }

    const sampleSize = scoringOrders.length;
    const weighted = positive * 100 + neutral * 65 + negative * 25;
    const score = sampleSize ? Math.round(weighted / sampleSize) : null;
    const level = getSatisfactionLevel(score ?? 0);

    return {
      score,
      level,
      sampleSize,
      dataSource: '渠道订单物流状态（最近80条）',
      sourceChannel: dominantChannel,
      sourceCountry: String(conv?.countrySource || state.countryByConvId[conversationId] || '未知'),
      channelEvidence: Object.entries(channelCounts)
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .slice(0, 3)
        .map(([channel, count]) => `${channelLabel(channel)}:${count}`)
        .join(' / '),
      metricSummary: `口径：正向×100 + 中性×65 + 负向×25；样本=${sampleSize}（正向${positive}/中性${neutral}/负向${negative})`,
      lastUpdatedAt: Date.now(),
    };
  }

  async function renderSatisfactionPanel(conv) {
    if (!els.serviceSatisfaction) return;

    if (!conv || !conv.id) {
      els.serviceSatisfaction.innerHTML = `
        <div class="empty-state" style="padding:20px 12px;">
          <div class="empty-state-icon">📊</div>
          <div class="empty-state-title">暂无满意度</div>
          <div class="empty-state-desc">请选择会话后查看</div>
        </div>
      `;
      return;
    }

    let snapshot;
    try {
      snapshot = await inferSatisfaction(conv);
    } catch (error) {
      console.error('加载满意度失败:', error);
      els.serviceSatisfaction.innerHTML = `
        <div class="satisfaction-card">
          <div class="satisfaction-row"><strong>满意度:</strong> 暂无法计算</div>
          <div class="satisfaction-row"><strong>数据来源:</strong> 渠道订单物流状态</div>
          <div class="satisfaction-row"><strong>说明:</strong> 获取渠道数据失败，请稍后重试</div>
        </div>
      `;
      return;
    }
    const updatedAt = new Date(snapshot.lastUpdatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });

    if (snapshot.score === null) {
      els.serviceSatisfaction.innerHTML = `
        <div class="satisfaction-card">
          <div class="satisfaction-row"><strong>满意度:</strong> 暂无数据</div>
          <div class="satisfaction-row"><strong>数据来源:</strong> ${escapeHtml(snapshot.dataSource)}</div>
          <div class="satisfaction-row"><strong>渠道来源:</strong> ${escapeHtml(channelLabel(snapshot.sourceChannel))}</div>
          <div class="satisfaction-row"><strong>口径说明:</strong> ${escapeHtml(snapshot.metricSummary || '无')}</div>
          <div class="satisfaction-row"><strong>国家来源:</strong> ${escapeHtml(snapshot.sourceCountry)}</div>
          <div class="satisfaction-row"><strong>更新时间:</strong> ${escapeHtml(updatedAt)}</div>
        </div>
      `;
      return;
    }

    els.serviceSatisfaction.innerHTML = `
      <div class="satisfaction-card">
        <div class="satisfaction-head">
          <div class="satisfaction-score">${snapshot.score}</div>
          <span class="satisfaction-level ${snapshot.level.key}">${escapeHtml(snapshot.level.label)}</span>
        </div>
        <div class="satisfaction-row"><strong>样本数:</strong> ${snapshot.sampleSize} 条入站消息</div>
        <div class="satisfaction-row"><strong>数据来源:</strong> ${escapeHtml(snapshot.dataSource)}</div>
        <div class="satisfaction-row"><strong>渠道来源:</strong> ${escapeHtml(channelLabel(snapshot.sourceChannel))}</div>
        <div class="satisfaction-row"><strong>渠道证据:</strong> ${escapeHtml(snapshot.channelEvidence || '无')}</div>
        <div class="satisfaction-row"><strong>口径说明:</strong> ${escapeHtml(snapshot.metricSummary || '无')}</div>
        <div class="satisfaction-row"><strong>国家来源:</strong> ${escapeHtml(snapshot.sourceCountry)}</div>
        <div class="satisfaction-row"><strong>更新时间:</strong> ${escapeHtml(updatedAt)}</div>
      </div>
    `;
  }

  function updateCustomerInfo(conversationId) {
    // 模拟客户信息
    if (els.customerId) els.customerId.textContent = conversationId;
    if (els.customerSource) els.customerSource.textContent = 'TikTok';
    
    // 客户国家
    if (els.customerCountry) {
      const backendCountry = state.countryByConvId[conversationId];
      if (backendCountry) {
        els.customerCountry.textContent = backendCountry;
      } else {
        const conversationLanguage = state.userLanguageByConvId[conversationId] || 'en-US';
        const countryByLanguage = {
          'zh-CN': '中国',
          'en-US': '美国',
          'th-TH': '泰国',
          'vi-VN': '越南',
          'id-ID': '印度尼西亚',
          'ms-MY': '马来西亚',
          'tl-PH': '菲律宾',
          'my-MM': '缅甸',
          'km-KH': '柬埔寨',
          'lo-LA': '老挝',
        };
        els.customerCountry.textContent = countryByLanguage[conversationLanguage] || '未知';
      }
    }
    
    // 语言信息
    if (els.primaryLanguage) els.primaryLanguage.textContent = state.userLanguageByConvId[conversationId] || 'en-US';
    if (els.lastDetectedLanguage) els.lastDetectedLanguage.textContent = state.userLanguageByConvId[conversationId] || 'en-US';
    if (els.translationProvider) els.translationProvider.textContent = translationProviderLabel(state.translationCheckProvider);
    if (els.translationMode) els.translationMode.textContent = '自动';
    
    // 会话信息
    if (els.conversationStatus) els.conversationStatus.textContent = '活跃';
    if (els.conversationPriority) els.conversationPriority.textContent = '普通';
    if (els.lastActive) els.lastActive.textContent = new Date().toLocaleString('zh-CN');
    
    // 时间信息
    if (els.firstContact) els.firstContact.textContent = new Date().toLocaleString('zh-CN');
    if (els.lastContact) els.lastContact.textContent = new Date().toLocaleString('zh-CN');
  }

  function updateRecentOrders(conversationId) {
    loadOrders(conversationId);
  }

  function updateAvailableCoupons(conversationId) {
    loadCoupons(conversationId);
  }

  // ---- 表情包选择器 ----

  function initEmojiPicker() {
    if (els.emojiPicker) {
      // 创建内置的表情包选择器
      const emojiCategories = {
        smileys: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '🥲', '☺️', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥸', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗', '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐', '🥴', '🤢', '🤮', '🤧', '🥵', '🥶', '🥳', '🎉', '🎊', '🎈', '🎁', '🎂', '🎀', '🎄', '🎅', '🤶', '🦌', '🎆', '🎇', '🎙️', '🎸', '🎹', '🎵', '🎶', '🎯', '🎨', '🎭', '🎪', '🎡', '🎢', '🎠', '🎏', '🎀', '🎁', '🎗️', '🎟️', '🎫', '🎖️'],
        animals: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤', '🐣', '🐥', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🐝', '🐛', '🦋', '🐌', '🐞', '🐜', '🕷️', '🦂', '🐢', '🐍', '🦎', '🦖', '🦕', '🐙', '🐚', '🐌', '🐛', '🦋', '🐜', '🐞', '🐢', '🐍'],
        food: ['🍕', '🍔', '🍟', '🌭', '🍿', '🧂', '🥓', '🥩', '🍖', '🌮', '🌯', '🥙', '🧀', '🍗', '🍘', '🍙', '🍚', '🍛', '🍜', '🍝', '🍠', '🍢', '🍣', '🍤', '🍥', '🥟', '🦪', '🍱', '🍲', '🍛', '🥘', '🍝', '🍜', '🍠', '🍢', '🍣', '🍤', '🍥', '🥟', '🦪', '🍩', '🍪', '🍰', '🍧', '🍨', '🍦', '🍯', '🧁', '🍮', '🍭'],
        activities: ['⚽', '🏀', '🏈', '🏐', '🏉', '🎾', '🏐', '🏏', '🏑', '🏒', '🏓', '🏸', '🏹', '🎣', '🎿', '⛷️', '🎳', '🏏', '🏑', '🏒', '🎯', '🎱', '🎮', '🎲', '🎯', '🎳', '🎰', '🎸', '🎹', '🎻', '🎷', '🎺', '🎵', '🎶', '🎧', '🎤', '🎨', '🎬', '🎭', '🎪', '🎡', '🎢', '🎠', '🎏', '🎀', '🎁', '🎗️', '🎟️', '🎫', '🎖️'],
        objects: ['💡', '🔦', '📱', '📲', '💻', '🖥️', '📷', '📹', '📺', '📻', '📟', '📠', '📡', '📞', '☎️', '📟', '📠', '📡', '📞', '☎️', '🔋', '🔌', '💾', '💿', '📀', '📼', '💽', '💾', '💿', '📀', '📄', '📃', '📑', '📈', '📉', '📊', '📋', '📌', '📍', '📎', '🖇️', '📏', '📐', '📕', '📗', '📘', '📙', '📚', '📖', '📃']
      };

      // 创建表情包选择器 HTML
      let emojiPickerHTML = `
        <div class="emoji-tabs">
          <button class="emoji-tab active" data-tab="smileys">😊</button>
          <button class="emoji-tab" data-tab="animals">🐶</button>
          <button class="emoji-tab" data-tab="food">🍕</button>
          <button class="emoji-tab" data-tab="activities">⚽</button>
          <button class="emoji-tab" data-tab="objects">💡</button>
        </div>
        <div class="emoji-content">
      `;

      // 添加每个分类的表情包
      for (const [category, emojis] of Object.entries(emojiCategories)) {
        emojiPickerHTML += `
          <div class="emoji-grid" data-tab="${category}" style="display: ${category === 'smileys' ? 'grid' : 'none'};">
            ${emojis.map(emoji => `
              <button class="emoji-item" data-emoji="${emoji}">
                ${emoji}
              </button>
            `).join('')}
          </div>
        `;
      }

      emojiPickerHTML += `
          </div>
      `;

      // 设置表情包选择器内容
      els.emojiPicker.innerHTML = emojiPickerHTML;

      // 添加标签页切换事件
      els.emojiPicker.querySelectorAll('.emoji-tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
          e.stopPropagation();
          const tabName = tab.getAttribute('data-tab');
          
          // 更新标签页状态
          els.emojiPicker.querySelectorAll('.emoji-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          
          // 显示对应分类的表情包
          els.emojiPicker.querySelectorAll('.emoji-grid').forEach(grid => {
            grid.style.display = 'none';
          });
          const activeGrid = els.emojiPicker.querySelector(`.emoji-grid[data-tab="${tabName}"]`);
          if (activeGrid) {
            activeGrid.style.display = 'grid';
          }
        });
      });

      // 添加表情包点击事件
      els.emojiPicker.querySelectorAll('.emoji-item').forEach(item => {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          const emoji = item.getAttribute('data-emoji');
          if (emoji && els.inputText) {
            document.execCommand('insertText', false, emoji);
            els.inputText.focus();
          }
          hideEmojiPicker();
        });
      });
    }
  }

  // 显示表情包选择器
  function showEmojiPicker() {
    if (els.emojiPicker) {
      els.emojiPicker.style.display = 'block';
    }
  }

  // 隐藏表情包选择器
  function hideEmojiPicker() {
    if (els.emojiPicker) {
      els.emojiPicker.style.display = 'none';
    }
  }

  function bindUi() {
    console.log('bindUi函数被调用');
    
    try {
      // 初始化els对象，确保DOM已完全加载
      els = {
        statsBar: $('statsBar'),
        convList: $('convList'),
        msgList: $('msgList'),
        chatTitle: $('chatTitle'),
        inputText: $('inputText'),
        translationCheckResult: $('translationCheckResult'),
        translationProviderSelect: $('translationProviderSelect'),
        btnSend: $('btnSend'),
        btnCheckTranslation: $('btnCheckTranslation'),
        btnRefresh: $('btnRefresh'),
        btnRelease: $('btnRelease'),
        btnClose: $('btnClose'),
        templateSuggestions: $('templateSuggestions'),
        channelStats: $('channelStats'),
        emojiPicker: $('emojiPicker'),
        recentOrders: $('recentOrders'),
        availableCoupons: $('availableCoupons'),
        customerId: $('customerId'),
        customerSource: $('customerSource'),
        customerCountry: $('customerCountry'),
        firstContact: $('firstContact'),
        lastContact: $('lastContact'),
        serviceSatisfaction: $('serviceSatisfaction'),
        userName: $('userName'),
        logoutBtn: $('logoutBtn'),
        btnAccountSettings: $('btnAccountSettings'),
        satisfactionSection: $('satisfactionSection'),
        recentOrdersSection: $('recentOrdersSection'),
        couponsSection: $('couponsSection'),
      };
      
      console.log('初始化els对象完成:', els);
      
      // 检查必要的元素
      for (const id of requiredIds) {
        if (!$(id)) console.warn(`[chat.js] Missing element id="${id}" in chat.html`);
      }
      
      // 顶部导航选项卡只做当前页高亮，跨页由 nav-config.js 统一处理
      const headerTabs = document.querySelectorAll('.header-tab');
      console.log('找到的header-tab元素数量:', headerTabs.length);
      headerTabs.forEach(tab => {
        if (tab) {
          tab.addEventListener('click', () => {
            const page = tab.getAttribute('data-page') || '';

            // 更新选项卡状态
            document.querySelectorAll('.header-tab').forEach(t => {
              if (t) t.classList.remove('active');
            });
            tab.classList.add('active');

            if (page && page !== 'chat.html') {
              window.location.href = page;
            }
          });
        }
      });

      // 会话过滤按钮
      document.querySelectorAll('.filter-btn').forEach(btn => {
        if (btn) {
          btn.addEventListener('click', () => {
            const filter = btn.getAttribute('data-filter');
            if (!filter) return;
            
            // 更新按钮状态
            document.querySelectorAll('.filter-btn').forEach(b => {
              if (b) b.classList.remove('active');
            });
            btn.classList.add('active');
            
            // 这里可以添加过滤逻辑
            console.log('应用过滤器:', filter);
          });
        }
      });

      if (els.btnRefresh) {
        els.btnRefresh.addEventListener('click', async () => {
          console.log('点击了刷新按钮');
          try {
            await loadConversations({ autoPickActive: true });
            await loadActiveConversation(true);
          } catch (error) {
            console.error('刷新会话失败:', error);
          }
        });
      }

      if (els.btnRelease) {
        els.btnRelease.addEventListener('click', releaseConversation);
      }

      if (els.btnClose) {
        els.btnClose.addEventListener('click', closeConversation);
      }

      if (els.btnSend) {
        els.btnSend.addEventListener('click', sendMessage);
      }
      if (els.btnCheckTranslation) {
        els.btnCheckTranslation.addEventListener('click', checkCurrentInputTranslation);
      }

      if (els.translationProviderSelect) {
        els.translationProviderSelect.innerHTML = TRANSLATION_PROVIDER_OPTIONS
          .map((item) => `<option value="${escapeHtml(item.value)}">${escapeHtml(item.label)}</option>`)
          .join('');
        els.translationProviderSelect.value = normalizeTranslationProvider(state.translationCheckProvider);
        els.translationProviderSelect.addEventListener('change', () => {
          state.translationCheckProvider = normalizeTranslationProvider(els.translationProviderSelect.value);
          state.lastTranslationCheck = null;
          if (els.translationCheckResult) {
            els.translationCheckResult.style.display = 'none';
            els.translationCheckResult.innerHTML = '';
          }
        });
      }

      if (els.btnAccountSettings) {
        const canShowAccountSettings =
          !!window.NAV_CONFIG &&
          typeof window.NAV_CONFIG.isPageVisible === 'function' &&
          window.NAV_CONFIG.isPageVisible('settings.html');
        if (canShowAccountSettings) {
          els.btnAccountSettings.addEventListener('click', () => {
            window.location.assign('settings.html#account');
          });
        } else {
          els.btnAccountSettings.style.display = 'none';
        }
      }

      if (els.recentOrdersSection) {
        els.recentOrdersSection.style.display = 'block';
      }
      if (els.couponsSection) {
        els.couponsSection.style.display = 'block';
      }
      if (els.satisfactionSection) {
        els.satisfactionSection.style.display = 'block';
      }

      renderSatisfactionPanel(null);

      if (els.inputText) {
        els.inputText.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
          }
        });
      }

      // 输入框事件监听器
      if (els.inputText) {
        els.inputText.addEventListener('input', handleInput);
      }
      
      // 点击页面其他地方隐藏模板建议
      document.addEventListener('click', (event) => {
        if (els.templateSuggestions && !els.templateSuggestions.contains(event.target) && event.target !== els.inputText) {
          hideTemplateSuggestions();
        }
      });
      
      // 富文本编辑器工具栏按钮事件
      document.querySelectorAll('.toolbar-btn').forEach(btn => {
        if (btn) {
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            if (btn.classList.contains('emoji-btn')) {
              // 切换表情包选择器显示/隐藏
              if (els.emojiPicker) {
                if (els.emojiPicker.style.display === 'block') {
                  hideEmojiPicker();
                } else {
                  showEmojiPicker();
                }
              }
            } else {
              const command = btn.getAttribute('data-command');
              document.execCommand(command, false, null);
              if (els.inputText) {
                els.inputText.focus();
              }
            }
          });
        }
      });
      
      // 点击页面其他地方隐藏表情包选择器
      document.addEventListener('click', (event) => {
        if (els.emojiPicker && !els.emojiPicker.contains(event.target) && !event.target.classList.contains('emoji-btn')) {
          hideEmojiPicker();
        }
      });
      
      // 退出登录按钮事件
      if (els.logoutBtn) {
        els.logoutBtn.addEventListener('click', logout);
        console.log('退出登录按钮事件绑定成功');
      } else {
        console.warn('退出登录按钮不存在');
      }
    } catch (error) {
      console.error('bindUi函数出错:', error);
    }
  }

  // 检查用户登录状态
  async function checkLoginStatus() {
    const user = localStorage.getItem('user');
    if (!user) {
      // 未登录，跳转到登录页面
      window.location.href = '/auth.html';
      return false;
    }
    
    try {
      const userData = JSON.parse(user);
      // 强校验：避免 localStorage 残留导致的 401 循环
      const profile = await httpJson(`${API_BASE}/api/v1/auth/me`);
      const normalized = profile && profile.username ? profile : userData;
      localStorage.setItem('user', JSON.stringify(normalized));
      return normalized;
    } catch (error) {
      console.error('解析用户数据失败:', error);
      // 解析失败，跳转到登录页面
      window.location.href = '/auth.html';
      return null;
    }
  }

  // 退出登录
  async function logout() {
    console.log('退出登录按钮被点击');
    try {
      await fetch(`${API_BASE}/api/v1/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch (error) {
      console.error('退出登录请求失败:', error);
    }
    localStorage.removeItem('user');
    localStorage.removeItem('access_token');
    console.log('localStorage已清除');
    window.location.href = '/auth.html';
    console.log('跳转到登录页面');
  }

  async function init() {
    console.log('init函数被调用');
    try {
      // 检查登录状态
      const currentUser = await checkLoginStatus();
      if (!currentUser) {
        return;
      }
      
      bindUi();

      if (els.userName) {
        els.userName.textContent = currentUser.username || '客服人员';
      }

      // 初始化实时链接状态为灰色
      const liveDot = document.getElementById('liveDot');
      if (liveDot) {
        liveDot.setAttribute('data-status', 'off');
      }

      // 初始化表情包选择器
      initEmojiPicker();

      // 先启动 SSE（保证你一打开页面就订阅，不会错过第一条事件）
      startSSE();

      // 再初次加载（会自动选最新会话）
      console.log('开始加载会话列表...');
      await loadConversations({ autoPickActive: true });
      
      // 检查是否有会话，如果没有，自动创建测试会话
      const listData = await httpJson(API.list);
      console.log('检查会话数量时的数据:', listData);
      let allConversations = [];
      if (listData && typeof listData === 'object') {
        if (listData.groups) {
          allConversations = [...(listData.groups.claimed || []), ...(listData.groups.unclaimed || [])];
        } else if (listData.items) {
          allConversations = listData.items;
        }
      }
      console.log('所有会话:', allConversations);
      if (allConversations.length === 0) {
        console.log('没有会话，自动创建测试会话...');
        const conversationId = await createTestConversation();
        if (conversationId) {
          // 自动领取会话
          const user = localStorage.getItem('user');
          if (user) {
            try {
              const userData = JSON.parse(user);
              const agentId = userData.username;
              await httpJson(API.claim, {
                method: 'POST',
                body: JSON.stringify({ agentId, conversationId })
              });
            } catch (error) {
              console.error('自动领取会话失败:', error);
            }
          }
          await loadConversations({ autoPickActive: true });
        }
      }
      
      await loadTodayStats();
      await loadTemplates();

      setTitle();

      // stats 保持 2s 轮询就行（你要“当天访问人数”实时跳动）
      setInterval(loadTodayStats, 2000);
    } catch (error) {
      console.error('init函数出错:', error);
    }
  }

  // 创建测试会话
  async function createTestConversation() {
    try {
      // 生成唯一的会话ID
      const conversationId = `test-${Date.now()}`;
      
      // 使用测试端点发送IN类型消息来创建会话
      const testText = '欢迎测试客服系统！这是一条测试消息。';
      const testUrl = API.test(conversationId, testText, 'test');
      
      console.log('开始创建测试会话:', conversationId);
      console.log('调用测试端点:', testUrl);
      
      const result = await httpJson(testUrl, { method: 'GET' });
      
      console.log('测试会话创建响应:', result);
      
      if (result && result.ok) {
        console.log('测试会话创建成功:', conversationId);
        return conversationId;
      } else {
        console.error('创建测试会话失败:', result.reason || result.error);
        return null;
      }
    } catch (error) {
      console.error('创建测试会话失败:', error);
      return null;
    }
  }

  // 加载订单数据
  async function loadOrders(conversationId = state.activeConversationId) {
    if (!els.recentOrders) return;

    const storeId = state.storeByConvId[conversationId] || state.activeStoreId;
    if (!storeId) {
      els.recentOrders.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🏬</div><div class="empty-state-title">未绑定店铺</div><div class="empty-state-desc">当前会话未找到店铺信息</div></div>';
      return;
    }
    
    els.recentOrders.innerHTML = '<div class="loading">加载中...</div>';
    
    try {
      const orderListRaw = await httpJson(`${API_BASE}/api/orders?storeId=${encodeURIComponent(String(storeId))}&limit=3`);
      const orderList = Array.isArray(orderListRaw) ? orderListRaw : [];
      
      if (orderList.length === 0) {
        els.recentOrders.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📋</div><div class="empty-state-title">暂无订单</div><div class="empty-state-desc">暂无订单数据</div></div>';
        return;
      }
      
      const statusLabel = (status) => {
        const value = String(status || '').toLowerCase();
        if (value === 'pending') return '待处理';
        if (value === 'processing') return '处理中';
        if (value === 'completed') return '已处理';
        if (value === 'cancelled') return '已取消';
        return status || '--';
      };

      const logisticsLabel = (status) => {
        const value = String(status || '').trim().toLowerCase();
        if (!value || value === '--') return '--';
        if (value.includes('delivered')) return '已签收';
        if (value.includes('out_for_delivery') || value.includes('out for delivery')) return '派送中';
        if (value.includes('in_transit') || value.includes('in transit')) return '运输中';
        if (value.includes('pending')) return '待发货';
        if (value.includes('shipped')) return '已发货';
        if (value.includes('exception') || value.includes('failed')) return '物流异常';
        return status;
      };

      els.recentOrders.innerHTML = orderList.map(order => `
        <div class="order-item">
          <div class="order-head">
            <div class="order-id">订单编号: ${escapeHtml(order.orderId || '--')}</div>
            <div class="order-status ${escapeHtml(String(order.status || '').toLowerCase())}">${escapeHtml(statusLabel(order.status))}</div>
          </div>
          <div class="order-sub">退款编号: ${escapeHtml(order.refundId || '--')}</div>
          <div class="order-sub">退款原因: ${escapeHtml(order.refundReason || '--')}</div>
          <div class="order-meta">
            <div class="order-amount">申请金额: ${escapeHtml(order.currency || '¥')}${Number(order.refundAmount ?? order.totalAmount ?? 0).toFixed(2)}</div>
            <div class="order-sub">订单状态: ${escapeHtml(order.orderStatus || '--')}</div>
          </div>
          <div class="order-sub">物流状态: ${escapeHtml(logisticsLabel(order.logisticsStatus || order.latestStatus || '--'))}${(order.logisticsUpdatedAt || order.latestStatusAt) ? ` · ${new Date(order.logisticsUpdatedAt || order.latestStatusAt).toLocaleString('zh-CN')}` : ''}</div>
          <div class="order-sub">物流来源: ${escapeHtml(order.logisticsSource || '渠道物流接口')}（${escapeHtml(order.logisticsChannel || 'UNKNOWN')}）</div>
        </div>
      `).join('');
    } catch (error) {
      console.error('加载订单失败:', error);
      els.recentOrders.innerHTML = '<div class="empty-state"><div class="empty-state-icon">❌</div><div class="empty-state-title">加载失败</div><div class="empty-state-desc">加载订单数据失败，请重试</div></div>';
    }
  }

  // 加载优惠券数据
  async function loadCoupons(conversationId = state.activeConversationId) {
    if (!els.availableCoupons) return;

    const storeId = state.storeByConvId[conversationId] || state.activeStoreId;
    if (!storeId) {
      els.availableCoupons.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🏬</div><div class="empty-state-title">未绑定店铺</div><div class="empty-state-desc">当前会话未找到店铺信息</div></div>';
      return;
    }
    
    els.availableCoupons.innerHTML = '<div class="loading">加载中...</div>';
    
    try {
      const couponsRaw = await httpJson(`${API_BASE}/api/coupons?storeId=${encodeURIComponent(storeId)}`);
      const now = Date.now();
      const coupons = (Array.isArray(couponsRaw) ? couponsRaw : []).filter((coupon) => {
        const isActive = String(coupon?.status || '').toLowerCase() === 'active';
        const endAt = coupon?.endDate ? new Date(coupon.endDate).getTime() : Number.POSITIVE_INFINITY;
        return isActive && endAt >= now;
      });
      
      if (coupons.length === 0) {
        els.availableCoupons.innerHTML = '<div class="empty-state"><div class="empty-state-icon">🎁</div><div class="empty-state-title">暂无优惠券</div><div class="empty-state-desc">暂无优惠券数据</div></div>';
        return;
      }
      
      els.availableCoupons.innerHTML = coupons.map(coupon => `
        <div class="coupon-item" data-code="${escapeHtml(coupon.code)}" data-value="${escapeHtml(String(coupon.value))}" data-type="${escapeHtml(coupon.type)}">
          <div class="coupon-code">${coupon.code}</div>
          <div class="coupon-value">${coupon.type === 'fixed_amount' ? '¥' : ''}${coupon.value}${coupon.type === 'percentage' ? '%' : ''}</div>
        </div>
      `).join('');

      els.availableCoupons.querySelectorAll('.coupon-item').forEach((node) => {
        node.addEventListener('click', async () => {
          const code = node.getAttribute('data-code');
          const value = node.getAttribute('data-value');
          const type = node.getAttribute('data-type');
          if (!code) return;

          const couponText = `优惠券码：${code}${value ? `（${type === 'fixed_amount' ? '¥' : ''}${value}${type === 'percentage' ? '%' : ''}）` : ''}`;
          try {
            await sendMessage(couponText, { skipTranslate: true });
            showQuickNotice('优惠券已发送');
          } catch (error) {
            console.error('发送优惠券失败:', error);
            showQuickNotice('发送失败，请重试');
          }
        });
      });
    } catch (error) {
      console.error('加载优惠券失败:', error);
      els.availableCoupons.innerHTML = '<div class="empty-state"><div class="empty-state-icon">❌</div><div class="empty-state-title">加载失败</div><div class="empty-state-desc">加载优惠券数据失败，请重试</div></div>';
    }
  }

  init().catch((e) => console.warn('[chat.js] 初始化失败', e));
})();