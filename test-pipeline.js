#!/usr/bin/env node

/**
 * AI 管道集成测试 - Redis + BullMQ 架构验证
 */

const fs = require('fs');
const path = require('path');

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logTest(name, status) {
  const symbol = status ? '✅' : '❌';
  const color = status ? 'green' : 'red';
  log(`${symbol} ${name}`, color);
}

async function runTests() {
  log('\n🚀 AI 管道集成测试 - Redis + BullMQ\n', 'blue');

  let passed = 0;
  let failed = 0;

  // 测试 1: 核心文件存在性
  log('▶️ 文件存在性检查', 'blue');
  const files = [
    'src/infra/mq/queue.constants.ts',
    'src/infra/mq/queue.config.ts',
    'src/infra/mq/queue.service.ts',
    'src/infra/mq/queue.module.ts',
    'src/modules/translation/workers/translation.worker.ts',
    'src/modules/webhook/workers/message-send.worker.ts',
  ];

  for (const file of files) {
    const filePath = path.join(__dirname, file);
    const exists = fs.existsSync(filePath);
    logTest(`  ${path.basename(file)}`, exists);
    exists ? passed++ : failed++;
  }

  // 测试 2: 配置检查
  log('\n▶️ 配置字段检查', 'blue');
  try {
    const configPath = path.join(__dirname, 'src/config/configuration.ts');
    const content = fs.readFileSync(configPath, 'utf8');
    const checks = [
      'FEATURE_SEND_QUEUE',
      'REDIS_HOST',
      'REDIS_PORT',
      'REDIS_PASSWORD',
      'REDIS_DB',
      'REDIS_TLS',
    ];
    for (const check of checks) {
      const exists = content.includes(check);
      logTest(`  ${check}`, exists);
      exists ? passed++ : failed++;
    }
  } catch (e) {
    logTest('  configuration.ts', false);
    failed++;
  }

  // 测试 3: UnifiedMessageFlowService 改动
  log('\n▶️ 消息流改动检查', 'blue');
  try {
    const filePath = path.join(__dirname, 'src/modules/chat-domain/services/unified-message-flow.service.ts');
    const content = fs.readFileSync(filePath, 'utf8');
    const checks = [
      'QueueService',
      'queueTranslationJob',
      'queueSendJob',
      'executeTranslationSync',
      'executeSendSync',
    ];
    for (const check of checks) {
      const exists = content.includes(check);
      logTest(`  ${check}`, exists);
      exists ? passed++ : failed++;
    }
  } catch (e) {
    logTest('  unified-message-flow.service.ts', false);
    failed++;
  }

  // 测试 4: 依赖安装
  log('\n▶️ 依赖安装检查', 'blue');
  try {
    const pkgPath = path.join(__dirname, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    logTest('  bullmq', !!pkg.dependencies.bullmq);
    logTest('  redis', !!pkg.dependencies.redis);
    if (pkg.dependencies.bullmq) passed++; else failed++;
    if (pkg.dependencies.redis) passed++; else failed++;
  } catch (e) {
    failed += 2;
  }

  // 测试 5: 编译产物
  log('\n▶️ 编译产物检查', 'blue');
  const compiled = fs.existsSync(path.join(__dirname, 'dist/main.js'));
  logTest('  dist/main.js', compiled);
  compiled ? passed++ : failed++;

  // 报告
  console.log('\n' + '='.repeat(50));
  const total = passed + failed;
  const percentage = Math.round((passed / total) * 100);
  log(`\n结果: ${passed}/${total} 通过 (${percentage}%)`, percentage === 100 ? 'green' : 'yellow');
  log(failed === 0 ? '✨ 所有检查通过！' : `⚠️ ${failed} 项检查失败`, failed === 0 ? 'green' : 'red');
  log('');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(e => {
  log(`❌ ${e.message}`, 'red');
  process.exit(1);
});
