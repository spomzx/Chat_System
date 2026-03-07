const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
require('dotenv').config();

const pino = require('pino');
const logger = pino({ level: 'info' });
app.use(require('pino-http')({ logger }));

// ⚠️ 兜底：重写 console.* 为 logger.*
console.log = (...args) => logger.info({ event: 'console.log', args });
console.warn = (...args) => logger.warn({ event: 'console.warn', args });
console.error = (...args) => logger.error({ event: 'console.error', args });

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

const PORT = process.env.PORT || 4000;

// 静态文件服务
app.use(express.static(path.join(__dirname, 'public')));

// 简单的路由
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 翻译代理路由：将翻译请求在服务器端使用配置的密钥调用第三方翻译服务
app.get('/translation/translate', async (req, res) => {
  try {
    const text = String(req.query.text || '');
    const target = String(req.query.target || 'zh-CN');
    const source = String(req.query.source || 'auto');
    if (!text) return res.status(400).json({ error: 'text is required' });

    const normalizeLang = (lang) => {
      const code = String(lang || '').trim();
      if (!code) return 'auto';
      const map = {
        auto: 'auto',
        zh: 'zh-CN',
        en: 'en-US',
        th: 'th-TH',
        vi: 'vi-VN',
        ms: 'ms-MY',
        tl: 'tl-PH',
        fil: 'tl-PH',
        id: 'id-ID',
        my: 'my-MM',
        km: 'km-KH',
        lo: 'lo-LA',
      };
      return map[code] || map[code.toLowerCase()] || code;
    };

    const normalizedTarget = normalizeLang(target);
    const normalizedSource = normalizeLang(source);
    if (normalizedTarget !== 'auto' && normalizedSource !== 'auto' && normalizedTarget === normalizedSource) {
      return res.json({ translatedText: text });
    }

    const appToBaidu = {
      auto: 'auto',
      'zh-CN': 'zh',
      'en-US': 'en',
      'th-TH': 'th',
      'ms-MY': 'ms',
      'vi-VN': 'vie',
      'tl-PH': 'fil',
      'id-ID': 'id',
      'my-MM': 'bur',
      'km-KH': 'km',
      'lo-LA': 'lo',
    };

    const appToMyMemory = {
      auto: 'auto',
      'zh-CN': 'zh-CN',
      'en-US': 'en',
      'th-TH': 'th',
      'ms-MY': 'ms',
      'vi-VN': 'vi',
      'tl-PH': 'tl',
      'id-ID': 'id',
      'my-MM': 'my',
      'km-KH': 'km',
      'lo-LA': 'lo',
    };

    const detectLanguageSimple = (rawText) => {
      const raw = String(rawText || '').trim();
      if (!raw) return 'en-US';
      const lower = raw.toLowerCase();

      if (/[\u4e00-\u9fff]/.test(raw)) return 'zh-CN';
      if (/[\u0e00-\u0e7f]/.test(raw)) return 'th-TH';
      if (/[ăâđêôơưĂÂĐÊÔƠƯ]/.test(raw)) return 'vi-VN';
      if (/[\u1000-\u109f]/.test(raw)) return 'my-MM';
      if (/[\u1780-\u17ff]/.test(raw)) return 'km-KH';
      if (/[\u0e80-\u0eff]/.test(raw)) return 'lo-LA';

      if (/(salamat|kumusta|magkano|ikaw|ako)/.test(lower)) return 'tl-PH';
      if (/(awak|bila|tidak|anda|saya)/.test(lower)) return 'ms-MY';
      if (/(kamu|berapa|dengan|untuk|saya)/.test(lower)) return 'id-ID';

      return 'en-US';
    };

    // 优先使用百度翻译（如果配置了环境变量）
    if (process.env.BAIDU_APPID && process.env.BAIDU_KEY) {
      const appid = process.env.BAIDU_APPID;
      const key = process.env.BAIDU_KEY;
      const endpoint = process.env.BAIDU_ENDPOINT || 'https://fanyi-api.baidu.com/api/trans/vip/translate';
      const salt = String(Math.floor(Math.random() * 1000000000));
      const crypto = require('crypto');
      const sign = crypto.createHash('md5').update(appid + text + salt + key).digest('hex');
      const from = appToBaidu[normalizedSource] || 'auto';
      const to = appToBaidu[normalizedTarget] || 'en';
      const url = `${endpoint}?q=${encodeURIComponent(text)}&from=${from}&to=${to}&appid=${appid}&salt=${salt}&sign=${sign}`;
      try {
        const resp = await fetch(url);
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.trans_result && data.trans_result[0] && data.trans_result[0].dst) {
            return res.json({ translatedText: data.trans_result[0].dst });
          }
        }
      } catch (error) {
        logger.warn({ event: 'translation.baidu.fail', error: error?.message || String(error) });
      }
    }

    // 兜底：MyMemory（免费，无需密钥）
    try {
      const detectedSource = normalizedSource === 'auto' ? detectLanguageSimple(text) : normalizedSource;
      const from = appToMyMemory[detectedSource] || 'en';
      const to = appToMyMemory[normalizedTarget] || 'en';
      if (from !== to) {
        const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(from)}|${encodeURIComponent(to)}`;
        const mmResp = await fetch(mmUrl);
        if (mmResp.ok) {
          const mmData = await mmResp.json();
          const translatedText = mmData?.responseData?.translatedText || mmData?.matches?.[0]?.translation;
          if (translatedText && String(translatedText).trim()) {
            return res.json({ translatedText });
          }
        }
      }
    } catch (error) {
      console.warn('MyMemory 翻译失败:', error?.message || error);
    }

    // 无可用翻译提供者时，返回原文
    return res.json({ translatedText: text });
  } catch (err) {
    console.error('翻译代理错误:', err);
    return res.status(500).json({ error: 'internal error' });
  }
});

// Socket.IO 连接处理
io.on('connection', (socket) => {
  logger.info({ event: 'socket.connect', socketId: socket.id });

  // 监听消息事件
  socket.on('message', (data) => {
    logger.info({ event: 'socket.message', socketId: socket.id, data });
    // 广播消息给所有客户端
    io.emit('message', data);
  });

  // 监听断开连接事件
  socket.on('disconnect', () => {
    logger.info({ event: 'socket.disconnect', socketId: socket.id });
  });
});

// 启动服务器
server.listen(PORT, () => {
  logger.info({ event: 'server.start', port: PORT });
});
