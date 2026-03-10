const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3001;
const publicDir = path.join(__dirname, 'public');

// 简单的静态文件服务器
const server = http.createServer((req, res) => {
  console.log(`${req.method} ${req.url}`);
  
  // 处理API请求
  if (req.url.startsWith('/api/')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      message: '测试API响应',
      timestamp: new Date().toISOString(),
      url: req.url
    }));
    return;
  }
  
  // 处理静态文件
  let filePath = req.url === '/' ? '/chat.html' : req.url;
  filePath = path.join(publicDir, filePath);
  
  // 检查文件是否存在
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // 如果文件不存在，返回 chat.html
      filePath = path.join(publicDir, 'chat.html');
    }
    
    // 根据扩展名设置 Content-Type
    const ext = path.extname(filePath);
    const contentType = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon'
    }[ext] || 'text/plain';
    
    fs.readFile(filePath, 'utf8', (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('文件未找到');
        return;
      }
      
      // 修复前端页面的API路径
      if (ext === '.html') {
        content = content.replace(
          /const API_BASE_URL = ['"][^'"]*['"]/g,
          'const API_BASE_URL = "http://localhost:3001/api"'
        );
        content = content.replace(
          /const SOCKET_URL = ['"][^'"]*['"]/g,
          'const SOCKET_URL = "ws://localhost:3001"'
        );
        // 修复HTML内联脚本中的API_BASE
        content = content.replace(
          /const API_BASE = window\.location\.origin && window\.location\.origin\.startsWith\('http'\)\s*\?\s*window\.location\.origin\s*:\s*['"][^'"]*['"]/g,
          'const API_BASE = "http://localhost:3001"'
        );
      }
      
      // 修复JS文件中的API_BASE
      if (ext === '.js') {
        content = content.replace(
          /const API_BASE = window\.location\.origin && window\.location\.origin\.startsWith\('http'\)\s*\?\s*window\.location\.origin\s*:\s*['"][^'"]*['"]/g,
          'const API_BASE = "http://localhost:3001"'
        );
      }
      
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    });
  });
});

server.listen(PORT, () => {
  console.log(`前端测试服务器运行在 http://localhost:${PORT}`);
  console.log(`请访问 http://localhost:${PORT}/chat.html`);
  console.log('正在提供静态文件服务...');
});