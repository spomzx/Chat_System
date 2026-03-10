// 客服系统前端配置文件
// 这个文件应该在所有HTML文件的<head>部分引入

(function() {
  // 环境检测
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const isDevelopment = isLocalhost || window.location.hostname.includes('dev.');
  const isProduction = !isDevelopment;
  
  // 默认配置
  const defaultConfig = {
    // API基础地址
    API_BASE: window.location.origin && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'http://localhost:4000',
    
    // API路径
    API_PATHS: {
      // 会话相关
      CONVERSATION: {
        LIST: '/conversation/list',
        GET: (id) => `/conversation/${encodeURIComponent(id)}`,
        SEND: (id) => `/message/${encodeURIComponent(id)}/send`,
        MARK_READ: (id) => `/conversation/${encodeURIComponent(id)}/read`,
        CLOSE: (id) => `/conversation/${id}/close`
      },
      
      // 统计
      STATS: {
        TODAY: '/stats/today'
      },
      
      // 消息模板
      TEMPLATES: '/message/templates',
      
      // SSE事件流
      SSE: '/api/v1/events',
      
      // 代理相关
      AGENT: {
        CLAIM: '/agent/claim',
        RELEASE: '/agent/release',
        HEARTBEAT: '/agent/heartbeat'
      },
      
      // 测试
      TEST: {
        INBOUND: (conversationId, text) => `/test/inbound?conversationId=${encodeURIComponent(conversationId)}&text=${encodeURIComponent(text)}`
      }
    },
    
    // WebSocket配置
    SOCKET_URL: window.location.origin && window.location.origin.startsWith('http')
      ? window.location.origin.replace('http', 'ws')
      : 'ws://localhost:4000',
    
    // 功能开关
    FEATURES: {
      SSE_ENABLED: true,
      WEBSOCKET_ENABLED: true,
      AUTO_REFRESH: true
    },
    
    // UI配置
    UI: {
      AUTO_REFRESH_INTERVAL: 30000, // 30秒
      NOTIFICATION_TIMEOUT: 5000,   // 5秒
      DEBOUNCE_DELAY: 300           // 300毫秒
    }
  };
  
  // 开发环境配置
  const devConfig = {
    API_BASE: window.location.origin && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'http://localhost:4000',
    SOCKET_URL: window.location.origin && window.location.origin.startsWith('http')
      ? window.location.origin.replace('http', 'ws')
      : 'ws://localhost:4000',
    FEATURES: {
      ...defaultConfig.FEATURES,
      DEBUG_LOGGING: true
    }
  };
  
  // 生产环境配置
  const prodConfig = {
    API_BASE: window.location.origin,
    SOCKET_URL: window.location.origin.replace('http', 'ws'),
    FEATURES: {
      ...defaultConfig.FEATURES,
      DEBUG_LOGGING: false
    }
  };
  
  // 合并配置
  let config;
  if (isProduction) {
    config = { ...defaultConfig, ...prodConfig };
  } else if (isDevelopment) {
    config = { ...defaultConfig, ...devConfig };
  } else {
    config = defaultConfig;
  }
  
  // 全局暴露配置
  window.APP_CONFIG = config;
  
  // 向后兼容
  window.API_BASE = config.API_BASE;
  window.SOCKET_URL = config.SOCKET_URL;
  
  console.log('客服系统前端配置已加载:', {
    environment: isProduction ? 'production' : (isDevelopment ? 'development' : 'unknown'),
    apiBase: config.API_BASE,
    socketUrl: config.SOCKET_URL
  });
})();