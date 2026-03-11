#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// 要更新的HTML文件列表
const htmlFiles = [
  'chat.html',
  'settings.html',
  'orders.html',
  'auto-reply.html',
  'system-logs.html',
  'channel-settings.html',
  'user-management.html',
  'api-test.html',
  'auth.html',
  'send-test-message.html'
];

// 要更新的JS文件列表
const jsFiles = [
  'chat.js'
];

function updateHtmlFile(filePath) {
  console.log(`处理文件: ${filePath}`);
  
  let content = fs.readFileSync(filePath, 'utf8');
  
  // 1. 在<head>标签后添加config.js引用
  const headEndIndex = content.indexOf('</head>');
  if (headEndIndex !== -1) {
    const configScript = '\n  <script src="config.js"></script>';
    content = content.slice(0, headEndIndex) + configScript + content.slice(headEndIndex);
  }
  
  // 2. 移除内联的API_BASE定义
  content = content.replace(
    /const API_BASE = window\.location\.origin && window\.location\.origin\.startsWith\('http'\)\s*\?\s*window\.location\.origin\s*:\s*['"][^'"]*['"];\s*\n/g,
    ''
  );
  
  // 3. 移除内联的SOCKET_URL定义
  content = content.replace(
    /const SOCKET_URL = ['"][^'"]*['"];\s*\n/g,
    ''
  );
  
  // 4. 移除内联的API_BASE_URL定义
  content = content.replace(
    /const API_BASE_URL = ['"][^'"]*['"];\s*\n/g,
    ''
  );
  
  // 5. 确保API_BASE变量在脚本中被正确使用（如果有的话）
  content = content.replace(/API_BASE/g, 'window.API_BASE || window.APP_CONFIG.API_BASE');
  content = content.replace(/SOCKET_URL/g, 'window.SOCKET_URL || window.APP_CONFIG.SOCKET_URL');
  
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`✓ 更新完成: ${filePath}`);
}

function updateJsFile(filePath) {
  console.log(`处理JS文件: ${filePath}`);
  
  let content = fs.readFileSync(filePath, 'utf8');
  
  // 1. 替换硬编码的API_BASE定义
  content = content.replace(
    /const API_BASE = window\.location\.origin && window\.location\.origin\.startsWith\('http'\)\s*\?\s*window\.location\.origin\s*:\s*['"][^'"]*['"];/,
    'const API_BASE = window.API_BASE || window.APP_CONFIG.API_BASE;'
  );
  
  // 2. 如果有API对象，确保使用正确的API_BASE
  content = content.replace(
    /const API = \{[\s\S]*?\};/,
    match => {
      return match.replace(/\$\{API_BASE\}/g, '${API_BASE}');
    }
  );
  
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`✓ 更新完成: ${filePath}`);
}

// 主函数
function main() {
  console.log('开始更新前端配置文件...\n');
  
  // 检查config.js是否存在
  const configPath = path.join(__dirname, 'public', 'config.js');
  if (!fs.existsSync(configPath)) {
    console.error('错误: config.js 不存在，请先创建它');
    process.exit(1);
  }
  
  // 更新HTML文件
  console.log('=== 更新HTML文件 ===');
  htmlFiles.forEach(fileName => {
    const filePath = path.join(__dirname, 'public', fileName);
    if (fs.existsSync(filePath)) {
      updateHtmlFile(filePath);
    } else {
      console.log(`⚠️ 文件不存在，跳过: ${fileName}`);
    }
  });
  
  // 更新JS文件
  console.log('\n=== 更新JS文件 ===');
  jsFiles.forEach(fileName => {
    const filePath = path.join(__dirname, 'public', fileName);
    if (fs.existsSync(filePath)) {
      updateJsFile(filePath);
    } else {
      console.log(`⚠️ 文件不存在，跳过: ${fileName}`);
    }
  });
  
  console.log('\n=== 更新完成 ===');
  console.log('已创建统一的配置文件系统：');
  console.log('- config.js: 集中管理所有前端配置');
  console.log('- window.APP_CONFIG: 全局配置对象');
  console.log('- window.API_BASE: 向后兼容');
  console.log('\n现在前端页面应该能够正确连接服务器了。');
}

// 执行主函数
if (require.main === module) {
  main();
}

module.exports = { updateHtmlFile, updateJsFile };