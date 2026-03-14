import fs from 'node:fs';
import crypto from 'node:crypto';
import sqlite3 from 'sqlite3';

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

function dbRun(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, (err) => (err ? reject(err) : resolve(true)));
  });
}

function buildSignature(secret, body, ts) {
  return crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
}

async function sendWebhook({ conversationId, messageId, text, storeId = 'store_v182' }) {
  const webhookSecret = readEnvValue('WEBHOOK_SECRET') || 'local_test_secret';
  const bodyObj = {
    conversation_id: conversationId,
    message_id: messageId,
    customer_id: `cust_${conversationId}`,
    customer_name: 'AutoReply Admin Test',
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

async function setConfig(db, key, value) {
  const text = Array.isArray(value) ? JSON.stringify(value) : String(value);
  await dbRun(
    db,
    `UPDATE auto_reply_config SET configValue = ?, updatedAt = datetime('now') WHERE configKey = ?`,
    [text, key],
  );
}

async function applyBaseConfig(db, patch = {}) {
  const base = {
    AUTO_REPLY_ENABLED: true,
    AUTO_REPLY_CONFIDENCE_THRESHOLD: 0.75,
    AUTO_REPLY_COOLDOWN_SECONDS: 30,
    AUTO_REPLY_MAX_PER_CONVERSATION: 3,
    AUTO_REPLY_ALLOWED_INTENTS: ['PRODUCT_KNOWLEDGE'],
    AUTO_REPLY_BLOCKED_INTENTS: ['ORDER_QUERY', 'HUMAN_AGENT'],
    AUTO_REPLY_WHITELIST_CONVERSATIONS: [],
    AUTO_REPLY_BLACKLIST_CONVERSATIONS: [],
    AUTO_REPLY_ALLOWED_CHANNELS: [],
    AUTO_REPLY_BLOCKED_CHANNELS: [],
    ...patch,
  };

  for (const [k, v] of Object.entries(base)) {
    await setConfig(db, k, v);
  }
}

async function getAutoReplyLogByMessageId(db, messageId) {
  return dbGet(
    db,
    `SELECT * FROM auto_reply_log WHERE messageId = ? ORDER BY id DESC LIMIT 1`,
    [messageId],
  );
}

async function runSingleScenario(db, scenario) {
  const ts = Date.now();
  const conversationId = scenario.conversationId || `conv_v182_${ts}_${Math.random().toString(16).slice(2, 6)}`;
  const messageId = `msg_v182_${ts}_${Math.random().toString(16).slice(2, 6)}`;

  const webhook = await sendWebhook({
    conversationId,
    messageId,
    text: scenario.text,
  });

  if (webhook.status !== 201) {
    return {
      pass: false,
      reason: `webhook status=${webhook.status}`,
      conversationId,
      messageId,
      webhook,
    };
  }

  await new Promise((r) => setTimeout(r, scenario.waitMs || 2600));

  const actualMsgId = webhook.json?.messageId || messageId;
  const row = await getAutoReplyLogByMessageId(db, actualMsgId);
  const policyDecision = row?.policyDecision || 'UNKNOWN';
  const sent = Boolean(row?.sent);

  const pass = policyDecision === scenario.expectDecision && sent === scenario.expectSent;

  return {
    pass,
    conversationId,
    messageId: actualMsgId,
    policyDecision,
    sent,
    expected: {
      policyDecision: scenario.expectDecision,
      sent: scenario.expectSent,
    },
    row,
  };
}

async function main() {
  const dbPath = readEnvValue('DATABASE_PATH') || 'chat_system.db';
  const db = new sqlite3.Database(dbPath);

  const output = [];

  // A: 全局关闭
  await applyBaseConfig(db, { AUTO_REPLY_ENABLED: false });
  const a = await runSingleScenario(db, {
    name: 'A 全局关闭',
    text: '这个手链适合送礼吗',
    expectDecision: 'BLOCK',
    expectSent: false,
  });
  output.push({ name: 'A 全局关闭', ...a });

  // B: 开启 + 商品问题
  await applyBaseConfig(db, { AUTO_REPLY_ENABLED: true });
  const b = await runSingleScenario(db, {
    name: 'B 开启+商品问题',
    text: '这个会不会掉色',
    expectDecision: 'ALLOW',
    expectSent: true,
  });
  output.push({ name: 'B 开启+商品问题', ...b });

  // C: 订单问题
  await applyBaseConfig(db, { AUTO_REPLY_ENABLED: true });
  const c = await runSingleScenario(db, {
    name: 'C 订单问题',
    text: 'TK10001',
    expectDecision: 'BLOCK',
    expectSent: false,
  });
  output.push({ name: 'C 订单问题', ...c });

  // D: 冷却限制（同会话连续两条）
  await applyBaseConfig(db, {
    AUTO_REPLY_ENABLED: true,
    AUTO_REPLY_COOLDOWN_SECONDS: 60,
  });
  const conversationD = `conv_v182_cooldown_${Date.now()}`;
  const d1 = await runSingleScenario(db, {
    name: 'D1 冷却首条',
    conversationId: conversationD,
    text: '这个手链适合送礼吗',
    expectDecision: 'ALLOW',
    expectSent: true,
  });
  const d2 = await runSingleScenario(db, {
    name: 'D2 冷却次条',
    conversationId: conversationD,
    text: '这个会不会掉色',
    expectDecision: 'BLOCK',
    expectSent: false,
  });
  output.push({ name: 'D 冷却限制-第一次', ...d1 });
  output.push({ name: 'D 冷却限制-第二次', ...d2 });

  // E: 单会话上限（关闭冷却，限制 1 次）
  await applyBaseConfig(db, {
    AUTO_REPLY_ENABLED: true,
    AUTO_REPLY_COOLDOWN_SECONDS: 0,
    AUTO_REPLY_MAX_PER_CONVERSATION: 1,
  });
  const conversationE = `conv_v182_max_${Date.now()}`;
  const e1 = await runSingleScenario(db, {
    name: 'E1 上限首条',
    conversationId: conversationE,
    text: '这个手链适合送礼吗',
    expectDecision: 'ALLOW',
    expectSent: true,
  });
  const e2 = await runSingleScenario(db, {
    name: 'E2 上限次条',
    conversationId: conversationE,
    text: '这个会不会掉色',
    expectDecision: 'BLOCK',
    expectSent: false,
  });
  output.push({ name: 'E 单会话上限-第一次', ...e1 });
  output.push({ name: 'E 单会话上限-第二次', ...e2 });

  // 恢复建议默认值
  await applyBaseConfig(db, {
    AUTO_REPLY_ENABLED: false,
    AUTO_REPLY_COOLDOWN_SECONDS: 30,
    AUTO_REPLY_MAX_PER_CONVERSATION: 3,
  });

  db.close();

  const passCount = output.filter((x) => x.pass).length;
  const failCount = output.length - passCount;

  console.log(JSON.stringify({
    total: output.length,
    passCount,
    failCount,
    results: output.map((x) => ({
      name: x.name,
      pass: x.pass,
      policyDecision: x.policyDecision,
      sent: x.sent,
      expected: x.expected,
      conversationId: x.conversationId,
      messageId: x.messageId,
      reason: x.reason,
    })),
  }, null, 2));

  if (failCount > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
