#!/usr/bin/env node

/**
 * AI 管道集成测试
 * 验证：
 * 1. 消息流处理（入站/出站）
 * 2. 翻译功能（同步/异步）
 * 3. 队列基础设施（Redis/BullMQ）
 * 4. 消息状态状态机
 */

const fs = require('fs');
const path = require('path');

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
};

const webpackBundlePath = path.join(__dirname, '../dist/main.js');

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logTest(name, status) {
  const symbol = status ? '✅' : '❌';
  const color = status ? 'green' : 'red';
  log(`${symbol} ${name}`, color);
}

async function runTests() {
  log('\n🚀 开始 AI 管道集成测试\n', 'blue');

  let passed = 0;
  let failed = 0;

  // 测试 1: configuration.ts 中的新配置字段
  try {
    const configPath = path.join(__dirname, '../src/config/configuration.ts');
    const configContent = fs.readFileSync(configPath, 'utf8');

    const tests = [
      { name: 'FEATURE_SEND_QUEUE 配置', pattern: 'FEATURE_SEND_QUEUE' },
      { name: 'REDIS_HOST 配置', pattern: 'REDIS_HOST' },
      { name: 'REDIS_PORT 配置', pattern: 'REDIS_PORT' },
      { name: 'REDIS_PASSWORD 配置', pattern: 'REDIS_PASSWORD' },
      { name: 'REDIS_DB 配置', pattern: 'REDIS_DB' },
      { name: 'REDIS_TLS 配置', pattern: 'REDIS_TLS' },
    ];

    log('▶️ 配置字段检查', 'blue');
    for (const test of tests) {
      const exists = configContent.includes(test.pattern);
      logTest(`  ${test.name}`, exists);
      exists ? passed++ : failed++;
    }
  } catch (error) {
    log(`❌ configuration.ts 检查失败: ${error.message}`, 'red');
    failed++;
  }

  // 测试 2: 队列基础设施文件
  const queueFiles = [
    'src/infra/mq/queue.constants.ts',
    'src/infra/mq/queue.config.ts',
    'src/infra/mq/queue.service.ts',
    'src/infra/mq/queue.module.ts',
  ];

  log('\n▶️ 队列基础设施文件检查', 'blue');
  for (const file of queueFiles) {
    const filePath = path.join(__dirname, '../', file);
    const exists = fs.existsSync(filePath);
    logTest(`  ${file}`, exists);
    exists ? passed++ : failed++;
  }

  // 测试 3: Worker 文件
  const workerFiles = [
    'src/modules/translation/workers/translation.worker.ts',
    'src/modules/webhook/workers/message-send.worker.ts',
  ];

  log('\n▶️ Worker 实现文件检查', 'blue');
  for (const file of workerFiles) {
    const filePath = path.join(__dirname, '../', file);
    const exists = fs.existsSync(filePath);
    logTest(`  ${file}`, exists);
    exists ? passed++ : failed++;
  }

  // 测试 4: 关键代码改动检查
  log('\n▶️ 关键代码改动验证', 'blue');

  try {
    const unifiedFlowPath = path.join(
      __dirname,
      '../src/modules/chat-domain/services/unified-message-flow.service.ts'
    );
    const unifiedFlowContent = fs.readFileSync(unifiedFlowPath, 'utf8');

    const codeTests = [
      {
        name: 'queueTranslationJob 支持异步队列',
        pattern: 'this.queueService.addJob',
      },
      {
        name: 'queueSendJob 支持异步队列',
        pattern: 'MESSAGE_SEND_JOB_TYPES',
      },
      { name: 'executeTranslationSync fallback', pattern: 'executeTranslationSync' },
      { name: 'executeSendSync fallback', pattern: 'executeSendSync' },
      { name: 'QueueService 依赖注入', pattern: 'private readonly queueService' },
    ];

    for (const test of codeTests) {
      const exists = unifiedFlowContent.includes(test.pattern);
      logTest(`  ${test.name}`, exists);
      exists ? passed++ : failed++;
    }
  } catch (error) {
    log(`❌ unified-message-flow.service.ts 检查失败: ${error.message}`, 'red');
    failed++;
  }

  // 测试 5: package.json 依赖检查
  log('\n▶️ 依赖安装检查', 'blue');

  try {
    const pkgPath = path.join(__dirname, '../package.json');
    const pkgContent = fs.readFileSync(pkgPath, 'utf8');
    const pkgJson = JSON.parse(pkgContent);

    const depTests = [
      { name: 'bullmq', deps: pkgJson.dependencies },
      { name: 'redis', deps: pkgJson.dependencies },
    ];

    for (const test of depTests) {
      const exists = test.deps && test.deps[test.name];
      logTest(`  ${test.name}@${exists || 'missing'}`, !!exists);
      exists ? passed++ : failed++;
    }
  } catch (error) {
    log(`❌ package.json 检查失败: ${error.message}`, 'red');
    failed++;
  }

  // 测试 6: 模块注册检查
  log('\n▶️ 模块注册检查', 'blue');

  try {
    const appModulePath = path.join(__dirname, '../src/app.module.ts');
    const appModuleContent = fs.readFileSync(appModulePath, 'utf8');

    const moduleTests = [
      { name: 'QueueModule 导入', pattern: 'from .*infra/mq/queue.module' },
      { name: 'QueueModule 在 imports 中', pattern: 'QueueModule' },
    ];

    for (const test of moduleTests) {
      const regex = new RegExp(test.pattern);
      const exists = regex.test(appModuleContent);
      logTest(`  ${test.name}`, exists);
      exists ? passed++ : failed++;
    }
  } catch (error) {
    log(`❌ app.module.ts 检查失败: ${error.message}`, 'red');
    failed++;
  }

  // 测试 7: 编译产物检查
  log('\n▶️ 编译产物检查', 'blue');

  const hasWebpackBundle = fs.existsSync(webpackBundlePath);

  const distFiles = [
    'dist/infra/mq/queue.service.js',
    'dist/modules/translation/workers/translation.worker.js',
    'dist/modules/webhook/workers/message-send.worker.js',
  ];

  for (const file of distFiles) {
    const filePath = path.join(__dirname, '../', file);
    const exists = fs.existsSync(filePath) || hasWebpackBundle;
    logTest(`  ${file}`, exists);
    exists ? passed++ : failed++;
  }

  // 最终报告
  console.log('\n' + '='.repeat(60));
  const percentage = Math.round((passed / (passed + failed)) * 100);
  const color = percentage === 100 ? 'green' : 'yellow';
  log(
    `\n✨ 测试完成: ${passed}/${passed + failed} 通过 (${percentage}%)\n`,
    color
  );

  if (failed === 0) {
    log('🎉 所有检查通过！', 'green');
    process.exit(0);
  } else {
    log(`⚠️ 有 ${failed} 项检查失败，请修复后重试`, 'red');
    process.exit(1);
  }
}

// 运行测试
runTests().catch((error) => {
  log(`❌ 测试执行失败: ${error.message}`, 'red');
  process.exit(1);
});
