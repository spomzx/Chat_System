const fs = require('fs');
const path = require('path');
const http = require('http');

console.log('=== 客服系统健康检查 ===\n');

// 1. 检查数据库
console.log('1. 数据库检查:');
const dbPath = path.join(__dirname, 'chat_system.db');
if (fs.existsSync(dbPath)) {
  console.log(`   ✓ 数据库文件: ${dbPath}`);
  console.log(`     大小: ${(fs.statSync(dbPath).size / 1024 / 1024).toFixed(2)} MB`);
  
  // 检查是否有备份
  const backupFiles = fs.readdirSync(__dirname).filter(f => f.startsWith('chat_system.db.'));
  if (backupFiles.length > 0) {
    console.log(`     备份文件: ${backupFiles.length}个`);
  }
} else {
  console.log(`   ✗ 数据库文件不存在: ${dbPath}`);
  console.log('   → 可能需要初始化数据库');
}

// 2. 检查前端文件
console.log('\n2. 前端文件检查:');
const publicDir = path.join(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  const publicFiles = fs.readdirSync(publicDir);
  const htmlFiles = publicFiles.filter(f => f.endsWith('.html'));
  console.log(`   ✓ 公共目录: ${publicDir}`);
  console.log(`     HTML文件: ${htmlFiles.length}个`);
  
  htmlFiles.forEach(file => {
    const size = fs.statSync(path.join(publicDir, file)).size;
    console.log(`     - ${file} (${size} bytes)`);
  });
} else {
  console.log(`   ✗ 公共目录不存在: ${publicDir}`);
}

// 3. 检查配置
console.log('\n3. 配置检查:');
const configFiles = ['.env', '.env.example', 'package.json'];
configFiles.forEach(file => {
  const fullPath = path.join(__dirname, file);
  if (fs.existsSync(fullPath)) {
    console.log(`   ✓ ${file} 存在`);
  } else {
    console.log(`   ✗ ${file} 不存在`);
  }
});

// 4. 检查源代码
console.log('\n4. 源代码检查:');
const srcDir = path.join(__dirname, 'src');
if (fs.existsSync(srcDir)) {
  const moduleDirs = fs.readdirSync(path.join(srcDir, 'modules'));
  console.log(`   ✓ 源代码目录存在`);
  console.log(`     模块数量: ${moduleDirs.length}个`);
  console.log(`     模块列表: ${moduleDirs.slice(0, 8).join(', ')}${moduleDirs.length > 8 ? '...' : ''}`);
} else {
  console.log(`   ✗ 源代码目录不存在: ${srcDir}`);
}

// 5. 检查当前服务状态
console.log('\n5. 服务状态检查:');
const testPort = 3001;
const server = http.createServer((req, res) => {
  res.writeHead(404);
  res.end();
});

server.listen(testPort, '127.0.0.1', () => {
  console.log(`   ✓ 端口 ${testPort} 可用`);
  server.close(() => {
    console.log('\n=== 检查完成 ===');
    console.log('\n建议修复步骤:');
    console.log('1. 数据库完整性检查');
    console.log('2. 清理并重新安装依赖: rm -rf node_modules package-lock.json && npm install');
    console.log('3. 编译TypeScript: npm run build');
    console.log('4. 启动测试: node --require source-map-support/register dist/main.js');
    console.log('\n前端访问:');
    console.log('  主页面: http://localhost:3000/chat.html');
    console.log('  自动回复: http://localhost:3000/auto-reply.html');
    console.log('  设置: http://localhost:3000/settings.html');
    console.log('  系统日志: http://localhost:3000/system-logs.html');
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`   ⚠ 端口 ${testPort} 已被占用 (可能有其他服务运行)`);
  } else {
    console.log(`   ✗ 端口 ${testPort} 检查失败: ${err.message}`);
  }
  console.log('\n=== 检查完成 ===');
});