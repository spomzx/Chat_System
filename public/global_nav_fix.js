document.addEventListener('DOMContentLoaded', () => {
  if (!window.NAV_CONFIG || typeof window.NAV_CONFIG.renderNavigation !== 'function') {
    return;
  }

  const currentPage =
    window.location.pathname.split('/').pop() || 'index.html';

  const headerContainer = document.querySelector('[data-nav-container="header-tabs"]');
  if (headerContainer) {
    window.NAV_CONFIG.renderNavigation(headerContainer, {
      currentPage,
      buttonClass: 'header-tab',
      activeClass: 'active',
    });
  }

  const globalContainers = document.querySelectorAll(
    '[data-nav-container="global-tabs"]',
  );
  globalContainers.forEach((container) => {
    window.NAV_CONFIG.renderNavigation(container, {
      currentPage,
      buttonClass: 'global-tab',
      activeClass: 'active',
    });
  });
});
