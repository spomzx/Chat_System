const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');

console.log('=== 快速启动客服系统 ===\n');

// 1. 检查基本依赖
console.log('1. 检查依赖...');
const requiredDirs = ['src', 'public', 'node_modules'];
requiredDirs.forEach(dir => {
  const exists = fs.existsSync(path.join(__dirname, dir));
  console.log(`   ${exists ? '✓' : '✗'} ${dir} ${exists ? '' : '不存在'}`);
});

// 2. 尝试直接编译TypeScript
console.log('\n2. 尝试编译TypeScript...');
try {
  // 检查是否安装了typescript
  const tscPath = path.join(__dirname, 'node_modules/.bin/tsc');
  if (fs.existsSync(tscPath)) {
    console.log('   ✓ TypeScript编译器可用');
    
    // 清理旧的dist目录
    const distPath = path.join(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      console.log('   ✓ dist目录存在，跳过清理');
    } else {
      console.log('   ✗ dist目录不存在，需要编译');
    }
  } else {
    console.log('   ⚠ TypeScript编译器未找到');
  }
} catch (err) {
  console.log(`   ✗ 检查失败: ${err.message}`);
}

// 3. 检查数据库连接
console.log('\n3. 检查数据库连接...');
const dbPath = path.join(__dirname, 'chat_system.db');
if (fs.existsSync(dbPath)) {
  console.log(`   ✓ 数据库文件: ${path.basename(dbPath)}`);
  
  // 尝试简单的SQLite查询
  try {
    const sqlite3 = require('sqlite3');
    const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY);
    db.all('SELECT name FROM sqlite_master WHERE type="table" LIMIT 5', (err, tables) => {
      if (err) {
        console.log(`   ✗ 数据库连接失败: ${err.message}`);
      } else {
        console.log(`   ✓ 数据库连接成功 (${tables.length}个表)`);
        tables.forEach(table => {
          console.log(`     - ${table.name}`);
        });
      }
      db.close();
    });
  } catch (err) {
    console.log(`   ⚠ SQLite模块问题: ${err.message}`);
  }
} else {
  console.log('   ✗ 数据库文件不存在');
}

// 4. 前端服务检查
console.log('\n4. 前端服务检查...');
try {
  // 使用node的http模块启动简单的静态文件服务
  const http = require('http');
  const PORT = 3002; // 使用不同的端口避免冲突
  
  const server = http.createServer((req, res) => {
    const filePath = req.url === '/' ? '/chat.html' : req.url;
    const fullPath = path.join(__dirname, 'public', filePath);
    
    // 检查文件是否存在
    fs.stat(fullPath, (err, stats) => {
      if (err || !stats.isFile()) {
        // 默认返回chat.html
        const defaultPath = path.join(__dirname, 'public', 'chat.html');
        fs.readFile(defaultPath, 'utf8', (err, content) => {
          if (err) {
            res.writeHead(404);
            res.end('页面未找到');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(content);
        });
        return;
      }
      
      // 读取文件并返回
      const ext = path.extname(fullPath);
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
      
      fs.readFile(fullPath, 'utf8', (err, content) => {
        if (err) {
          res.writeHead(500);
          res.end('服务器错误');
          return;
        }
        
        // 如果是HTML文件，修复API路径
        if (ext === '.html') {
          content = content.replace(
            /const API_BASE_URL = ['"][^'"]*['"]/g,
            'const API_BASE_URL = "/api"'
          );
          content = content.replace(
            /const SOCKET_URL = ['"][^'"]*['"]/g,
            'const SOCKET_URL = "ws://localhost:3002"'
          );
        }
        
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      });
    });
  });
  
  server.listen(PORT, () => {
    console.log(`   ✓ 前端服务器启动: http://localhost:${PORT}`);
    console.log(`     主页面: http://localhost:${PORT}`);
    console.log(`     自动回复: http://localhost:${PORT}/auto-reply.html`);
    console.log(`     设置: http://localhost:${PORT}/settings.html`);
    console.log(`     系统日志: http://localhost:${PORT}/system-logs.html`);
    console.log('\n=== 启动完成 ===');
    console.log('\n注意:');
    console.log('1. 这是一个临时前端服务器');
    console.log('2. 后端API功能暂时不可用（依赖问题）');
    console.log('3. 你可以查看页面布局，但功能按钮可能无法正常工作');
    console.log('4. 需要解决后端依赖问题才能获得完整功能');
  });
  
  // 优雅退出
  process.on('SIGINT', () => {
    console.log('\n正在关闭服务器...');
    server.close(() => {
      process.exit(0);
    });
  });
  
} catch (err) {
  console.log(`   ✗ 前端服务器启动失败: ${err.message}`);
}