(function initConsoleNavConfig() {
  // Console navigation config for MVP multi-page admin console.
  const defaultFeatures = {
    agent: false,
    order: false,
    dashboard: false,
    analytics: false,
    logs: false,
    dataExport: false,
    settings: false,
    userManagement: false,
    templates: false,
    offlineChat: false,
  };

  const externalFlags =
    (window.APP_FEATURE_FLAGS && typeof window.APP_FEATURE_FLAGS === 'object'
      ? window.APP_FEATURE_FLAGS
      : {}) || {};

  const features = {
    ...defaultFeatures,
    ...externalFlags,
  };

  const NAV_ITEMS = [
    { key: 'chat', label: '会话', href: 'chat.html', core: true },
    { key: 'autoReply', label: '自动回复', href: 'auto-reply.html', core: true },
    {
      key: 'autoReplyAdmin',
      label: '自动回复控制台',
      href: 'auto-reply-admin.html',
      core: true,
    },
    {
      key: 'aiOpsDashboard',
      label: 'AI运营看板',
      href: 'ai-ops-dashboard.html',
      core: true,
    },
    {
      key: 'channelSettings',
      label: '渠道设置',
      href: 'channel-settings.html',
      core: true,
    },
    { key: 'order', label: '订单', href: 'orders.html', feature: 'order' },
    { key: 'dashboard', label: '仪表盘', href: 'settings.html', feature: 'dashboard' },
    { key: 'analytics', label: '分析', href: 'templates.html', feature: 'analytics' },
    { key: 'logs', label: '系统日志', href: 'system-logs.html', feature: 'logs' },
    {
      key: 'userManagement',
      label: '用户管理',
      href: 'user-management.html',
      feature: 'userManagement',
    },
    {
      key: 'offlineChat',
      label: '离线会话',
      href: 'offline-chat.html',
      feature: 'offlineChat',
    },
  ];

  function isEnabled(item) {
    if (item.core) {
      return true;
    }

    if (!item.feature) {
      return false;
    }

    return Boolean(features[item.feature]);
  }

  function getVisibleNavItems() {
    return NAV_ITEMS.filter(isEnabled);
  }

  function getCurrentPageName() {
    const pathname = (window.location.pathname || '').split('/');
    return pathname[pathname.length - 1] || 'index.html';
  }

  function renderNavigation(container, options) {
    if (!container) {
      return;
    }

    const currentPage = options?.currentPage || getCurrentPageName();
    const className = options?.buttonClass || 'header-tab';
    const activeClass = options?.activeClass || 'active';

    const html = getVisibleNavItems()
      .map((item) => {
        const isActive = currentPage === item.href;
        const classes = isActive ? `${className} ${activeClass}` : className;
        return `<button class="${classes}" data-page="${item.href}" type="button">${item.label}</button>`;
      })
      .join('');

    container.innerHTML = html;

    container.querySelectorAll(`[data-page]`).forEach((button) => {
      button.addEventListener('click', () => {
        const target = button.getAttribute('data-page');
        if (target && target !== currentPage) {
          window.location.href = target;
        }
      });
    });
  }

  function isPageVisible(page) {
    return getVisibleNavItems().some((item) => item.href === page);
  }

  const consoleNavConfig = {
    features,
    getVisibleNavItems,
    renderNavigation,
    isPageVisible,
  };

  // Backward-compatible alias used by existing pages.
  window.CONSOLE_NAV_CONFIG = consoleNavConfig;
  window.NAV_CONFIG = consoleNavConfig;
})();
