const fs = require('fs');

console.log('=== 数据库文件检查 ===');
const dbPath = './chat_system.db';
if (fs.existsSync(dbPath)) {
  const stats = fs.statSync(dbPath);
  console.log(`✓ 数据库文件存在: ${dbPath}`);
  console.log(`  大小: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  修改时间: ${stats.mtime.toLocaleString()}`);
} else {
  console.log(`✗ 数据库文件不存在: ${dbPath}`);
}

console.log('\n=== 包管理器安装状态检查 ===');
const packageLock = './package-lock.json';
if (fs.existsSync(packageLock)) {
  const pkgLock = JSON.parse(fs.readFileSync(packageLock, 'utf8'));
  console.log(`✓ package-lock.json 存在 (版本: ${pkgLock.lockfileVersion})`);
  
  // 检查主要依赖
  console.log('\n=== 主要依赖检查 ===');
  const deps = pkgLock.packages['']?.dependencies || {};
  const importantDeps = {
    '@nestjs/common': deps['@nestjs/common'],
    '@nestjs/core': deps['@nestjs/core'],
    'express': deps['express'],
    'sqlite3': deps['sqlite3'],
    'socket.io': deps['socket.io'],
    'typeorm': deps['typeorm']
  };
  
  Object.entries(importantDeps).forEach(([dep, version]) => {
    if (version) {
      console.log(`  ✓ ${dep}: ${version}`);
    } else {
      console.log(`  ✗ ${dep}: 未找到`);
    }
  });
} else {
  console.log('✗ package-lock.json 不存在');
}

console.log('\n=== 文件结构检查 ===');
const importantFiles = [
  'src/main.ts',
  'src/app.module.ts',
  'public/chat.html',
  'public/chat.js',
  'public/chat.css',
  '.env.example'
];

importantFiles.forEach(file => {
  const exists = fs.existsSync(file);
  console.log(`${exists ? '✓' : '✗'} ${file} ${exists ? '' : '不存在'}`);
});

console.log('\n=== 配置检查 ===');
try {
  const packageJson = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
  console.log(`项目名称: ${packageJson.name}`);
  console.log(`Node版本: ${packageJson.engines?.node || '未指定'}`);
  console.log(`启动脚本: ${JSON.stringify(packageJson.scripts)}`);
} catch (err) {
  console.log('✗ 无法读取 package.json:', err.message);
}

console.log('\n=== 问题总结 ===');
console.log('1. 需要修复的依赖问题:');
console.log('   - Express 5.x 与 @nestjs/serve-static 的兼容性问题');
console.log('   - SQLite3 原生模块需要重新编译');
console.log('2. 前端问题:');
console.log('   - 按钮失效是因为依赖的后端API服务无法启动');
console.log('3. 临时解决方案:');
console.log('   - 使用测试服务器提供静态文件服务');
console.log('   - 地址: http://localhost:3001');