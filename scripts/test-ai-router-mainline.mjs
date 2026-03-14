import fs from 'node:fs';
import crypto from 'node:crypto';
import sqlite3 from 'sqlite3';

function parseArg(name, fallback = '') {
  const prefix = `--${name}=`;
  const arg = process.argv.find((x) => x.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : fallback;
}

function readWebhookSecret() {
  const envPath = '.env';
  if (!fs.existsSync(envPath)) return process.env.WEBHOOK_SECRET || 'local_test_secret';
  const envText = fs.readFileSync(envPath, 'utf8');
  const match = envText.match(/^WEBHOOK_SECRET=(.*)$/m);
  return (match?.[1] || process.env.WEBHOOK_SECRET || 'local_test_secret').trim();
}

function dbGet(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(row || null);
    });
  });
}

function buildSignature(secret, body, ts) {
  const payload = `${ts}.${body}`;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

async function sendInboundWebhook({ conversationId, messageId, text }) {
  const bodyObj = {
    conversation_id: conversationId,
    message_id: messageId,
    customer_id: `cust_${conversationId}`,
    customer_name: 'Router Test',
    store_id: 'store_v161',
    text,
    language: 'zh-CN',
  };

  const body = JSON.stringify(bodyObj);
  const ts = Math.floor(Date.now() / 1000);
  const secret = readWebhookSecret();
  const sig = buildSignature(secret, body, ts);

  const endpoints = [
    'http://localhost:4000/api/v1/webhook/shopify',
    'http://localhost:4000/api/v1/webhook/webhook/shopify',
  ];

  for (const url of endpoints) {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-webhook-signature': `sha256=${sig}`,
        'x-webhook-timestamp': String(ts),
      },
      body,
    });

    const json = await response.json();
    if (response.status !== 404) {
      return { status: response.status, json, url };
    }
  }

  return {
    status: 404,
    json: { message: 'No webhook endpoint matched' },
    url: endpoints[endpoints.length - 1],
  };
}

async function main() {
  const conversationId = parseArg('conversationId', `conv_${Date.now()}`);
  const messageId = parseArg('messageId', `msg_${Date.now()}`);
  const text = parseArg('text', 'TK10001');

  const db = new sqlite3.Database('chat_system.db');
  const before = await dbGet(
    db,
    'SELECT COUNT(1) AS c FROM ai_router_log WHERE conversationId = ?',
    [conversationId],
  );

  const webhook = await sendInboundWebhook({ conversationId, messageId, text });
  await new Promise((resolve) => setTimeout(resolve, 1500));

  const after = await dbGet(
    db,
    'SELECT COUNT(1) AS c FROM ai_router_log WHERE conversationId = ?',
    [conversationId],
  );

  const message = await dbGet(
    db,
    'SELECT id, conversationId, translationStatus, rawPayload FROM message WHERE id = ?',
    [webhook.json?.messageId || messageId],
  );

  const routerLog = await dbGet(
    db,
    'SELECT * FROM ai_router_log WHERE messageId = ? ORDER BY id DESC LIMIT 1',
    [webhook.json?.messageId || messageId],
  );

  db.close();

  console.log(
    JSON.stringify(
      {
        conversationId,
        messageId: webhook.json?.messageId || messageId,
        webhook,
        aiRouterLogCountBefore: before?.c || 0,
        aiRouterLogCountAfter: after?.c || 0,
        message,
        routerLog,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
