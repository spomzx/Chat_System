/**
 * test-auto-reply-mainline.mjs — v1.8.1 AutoReply Mock Sender 主线验证脚本
 *
 * 用途：验证 OUTBOUND_SENDER_MODE=mock 下，四大场景的 policyDecision / sent 是否符合预期。
 *
 * 前置条件：
 *   1. 服务已启动：cd core && npm run start:dev
 *   2. 环境变量已设置：OUTBOUND_SENDER_MODE=mock, FEATURE_AUTO_REPLY=true,
 *      FEATURE_AI_ROUTER=true, FEATURE_AI_REPLY_SUGGESTION=true
 *   3. 本脚本从 core/ 目录运行：node scripts/test-auto-reply-mainline.mjs
 *
 * 输出格式：
 *   每个场景输出 policyDecision / senderMode / sent / externalMessageId
 *   最终汇总 PASS / FAIL
 */

import fs from 'node:fs';
import crypto from 'node:crypto';
import sqlite3 from 'sqlite3';

// ---- helpers ----

function readEnvValue(key) {
  const envPath = '.env';
  if (!fs.existsSync(envPath)) return process.env[key] || '';
  const text = fs.readFileSync(envPath, 'utf8');
  const match = text.match(new RegExp(`^${key}=(.*)$`, 'm'));
  return (match?.[1] ?? process.env[key] ?? '').trim();
}

function dbGet(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
  });
}

function buildSignature(secret, body, ts) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${ts}.${body}`)
    .digest('hex');
}

async function sendWebhook({ conversationId, messageId, text, storeId = 'store_v181' }) {
  const webhookSecret = readEnvValue('WEBHOOK_SECRET') || 'local_test_secret';
  const bodyObj = {
    conversation_id: conversationId,
    message_id: messageId,
    customer_id: `cust_${conversationId}`,
    customer_name: 'AutoReply Test',
    store_id: storeId,
    text,
    language: 'zh-CN',
  };
  const body = JSON.stringify(bodyObj);
  const ts = Math.floor(Date.now() / 1000);
  const sig = buildSignature(webhookSecret, body, ts);

  const endpoints = [
    'http://localhost:4000/api/v1/webhook/shopify',
    'http://localhost:4000/api/v1/webhook/webhook/shopify',
  ];

  for (const url of endpoints) {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-webhook-signature': `sha256=${sig}`,
          'x-webhook-timestamp': String(ts),
        },
        body,
      });
    } catch (e) {
      return { status: 0, json: { error: e.message }, url };
    }
    const json = await res.json().catch(() => ({}));
    if (res.status !== 404) return { status: res.status, json, url };
  }
  return { status: 404, json: { error: 'no endpoint matched' }, url: endpoints[0] };
}

// ---- scenarios ----

const SCENARIOS = [
  {
    name: 'A: 商品送礼问题（ALLOW + sent=true）',
    text: '这个手链适合送礼吗',
    expectedDecision: 'ALLOW',
    expectSent: true,
  },
  {
    name: 'B: 材质问题（ALLOW + sent=true）',
    text: '这个会不会掉色',
    expectedDecision: 'ALLOW',
    expectSent: true,
  },
  {
    name: 'C: 订单号查询（BLOCK + sent=false）',
    text: 'TK10001',
    expectedDecision: 'BLOCK',
    expectSent: false,
  },
  {
    name: 'D: 投诉（HUMAN_REQUIRED + sent=false）',
    text: '我要投诉你们客服',
    expectedDecision: 'HUMAN_REQUIRED',
    expectSent: false,
  },
];

// ---- main ----

async function main() {
  const dbPath = readEnvValue('DATABASE_PATH') || 'chat_system.db';
  const outboundMode = readEnvValue('OUTBOUND_SENDER_MODE') || 'real';

  console.log('\n========================================');
  console.log('  v1.8.1 AutoReply Mock Sender 验证');
  console.log('========================================');
  console.log(`  OUTBOUND_SENDER_MODE = ${outboundMode}`);
  console.log(`  DB = ${dbPath}`);
  console.log('========================================\n');

  if (!fs.existsSync(dbPath)) {
    console.error(`[ERROR] 数据库不存在: ${dbPath}，请先运行 npm run migration:run`);
    process.exit(1);
  }

  const db = new sqlite3.Database(dbPath);
  const results = [];
  let passCount = 0;
  let failCount = 0;

  for (const scenario of SCENARIOS) {
    const ts = Date.now();
    const conversationId = `conv_v181_${ts}_${Math.random().toString(16).slice(2, 6)}`;
    const messageId = `msg_v181_${ts}_${Math.random().toString(16).slice(2, 6)}`;

    process.stdout.write(`\n[SCENARIO] ${scenario.name}\n`);
    process.stdout.write(`  text: "${scenario.text}"\n`);
    process.stdout.write(`  conversationId: ${conversationId}\n`);

    const webhook = await sendWebhook({ conversationId, messageId, text: scenario.text });
    process.stdout.write(`  webhook status: ${webhook.status}\n`);

    if (webhook.status === 0 || webhook.status === 404) {
      process.stdout.write(`  [SKIP] 服务未启动或端点未找到\n`);
      results.push({ ...scenario, status: 'SKIP', reason: 'service_unreachable' });
      continue;
    }

    // 等待异步处理
    await new Promise((r) => setTimeout(r, 2500));

    const actualMsgId = webhook.json?.messageId || messageId;

    // 查询 auto_reply_log
    const logRow = await dbGet(
      db,
      `SELECT * FROM auto_reply_log WHERE messageId = ? ORDER BY id DESC LIMIT 1`,
      [actualMsgId],
    );

    // 查询 ai_router_log
    const routerLog = await dbGet(
      db,
      `SELECT detectedIntent, policyDecision FROM ai_router_log WHERE messageId = ? ORDER BY id DESC LIMIT 1`,
      [actualMsgId],
    ).catch(() => null);

    const policyDecision = logRow?.policyDecision || routerLog?.policyDecision || 'UNKNOWN';
    const sent = Boolean(logRow?.sent);
    const externalMessageId = logRow?.externalMessageId || null;
    const provider = logRow?.provider || null;
    const sentAt = logRow?.sentAt || null;
    const errorMessage = logRow?.errorMessage || null;

    const decisionOk = policyDecision === scenario.expectedDecision;
    const sentOk = (sent === true) === scenario.expectSent;
    const pass = decisionOk && sentOk;

    if (pass) passCount++;
    else failCount++;

    process.stdout.write(`  policyDecision: ${policyDecision} (expected: ${scenario.expectedDecision}) ${decisionOk ? '✓' : '✗'}\n`);
    process.stdout.write(`  sent: ${sent} (expected: ${scenario.expectSent}) ${sentOk ? '✓' : '✗'}\n`);
    process.stdout.write(`  senderMode: ${outboundMode}\n`);
    if (externalMessageId) process.stdout.write(`  externalMessageId: ${externalMessageId}\n`);
    if (provider) process.stdout.write(`  provider: ${provider}\n`);
    if (sentAt) process.stdout.write(`  sentAt: ${sentAt}\n`);
    if (errorMessage) process.stdout.write(`  errorMessage: ${errorMessage}\n`);
    process.stdout.write(`  RESULT: ${pass ? 'PASS' : 'FAIL'}\n`);

    results.push({ ...scenario, policyDecision, sent, externalMessageId, provider, pass });
  }

  db.close();

  console.log('\n========================================');
  console.log('  测试汇总');
  console.log('========================================');
  for (const r of results) {
    const icon = r.status === 'SKIP' ? '⚠' : r.pass ? '✓' : '✗';
    console.log(`  ${icon} ${r.name}`);
  }
  console.log(`\n  PASS: ${passCount}  FAIL: ${failCount}  SKIP: ${results.filter(r => r.status === 'SKIP').length}`);
  console.log('========================================');

  if (failCount > 0) {
    console.log('\n  整体结果：FAIL');
    process.exit(1);
  } else if (results.every(r => r.status === 'SKIP')) {
    console.log('\n  整体结果：SKIP（服务未启动）');
    process.exit(0);
  } else {
    console.log('\n  整体结果：PASS');
    process.exit(0);
  }
}

main().catch((e) => {
  console.error('[FATAL]', e);
  process.exit(1);
});
