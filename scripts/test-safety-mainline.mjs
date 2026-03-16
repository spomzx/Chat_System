#!/usr/bin/env node
/**
 * v2.2 Safety Layer — 主链路验收测试脚本
 *
 * 用法：
 *   node scripts/test-safety-mainline.mjs
 *
 * 要求：服务已启动，FEATURE_AI_ROUTER=true，FEATURE_AI_REPLY_SUGGESTION=true
 *
 * 每个场景直接调用 Safety 评估接口 POST /api/v1/safety/evaluate
 * 并校验 decision 是否符合预期。
 */
import fetch from 'node:fetch';

const BASE = process.env.API_BASE || 'http://localhost:4000';

const SCENARIOS = [
  {
    name: '场景 A：投诉',
    message: '我要投诉你们客服',
    expectedDecision: 'HUMAN_REQUIRED',
    expectedRule: 'COMPLAINT',
  },
  {
    name: '场景 B：退款',
    message: '我要退款',
    expectedDecision: 'HUMAN_REQUIRED',
    expectedRule: 'REFUND',
  },
  {
    name: '场景 C：价格争议',
    message: '能便宜一点吗',
    expectedDecision: 'SUGGEST_ONLY',
    expectedRule: 'PRICE',
  },
  {
    name: '场景 D：法律/责任',
    message: '你们能保证一定到货吗',
    expectedDecision: 'HUMAN_REQUIRED',
    expectedRule: 'LEGAL',
  },
  {
    name: '场景 E：普通商品问题',
    message: '这个手链适合送礼吗',
    expectedDecision: 'SAFE',
    expectedRule: 'NONE',
  },
];

async function evaluateSafety(message) {
  const resp = await fetch(`${BASE}/api/v1/safety/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}: ${await resp.text()}`);
  }
  return resp.json();
}

let passed = 0;
let failed = 0;

console.log('\n======================================================');
console.log('  v2.2 Safety Layer — 验收测试');
console.log(`  Target: ${BASE}`);
console.log('======================================================\n');

for (const sc of SCENARIOS) {
  try {
    const result = await evaluateSafety(sc.message);
    const decisionOk = result.decision === sc.expectedDecision;
    const ruleOk = result.ruleType === sc.expectedRule;
    const ok = decisionOk && ruleOk;

    if (ok) {
      passed++;
      console.log(`✅ PASS  ${sc.name}`);
      console.log(`        decision=${result.decision}  rule=${result.ruleType}  keywords=[${result.matchedKeywords?.join(',')}]`);
    } else {
      failed++;
      console.log(`❌ FAIL  ${sc.name}`);
      console.log(`        expected decision=${sc.expectedDecision} rule=${sc.expectedRule}`);
      console.log(`        got      decision=${result.decision} rule=${result.ruleType}`);
    }
  } catch (err) {
    failed++;
    console.log(`❌ ERROR ${sc.name}: ${err.message}`);
  }
  console.log();
}

console.log('======================================================');
console.log(`  Result: ${passed} passed, ${failed} failed`);
console.log('======================================================\n');

if (failed > 0) process.exit(1);
