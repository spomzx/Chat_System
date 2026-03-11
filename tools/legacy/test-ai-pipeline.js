#!/usr/bin/env node

/**
 * AI 客服系统自动测试脚本（可直接用于汇报）
 *
 * 功能：
 * 1. 自动调用 /api/v1/message/debug/test
 * 2. 自动带 JWT Token
 * 3. 测试规则命中、模板回复、AI fallback
 * 4. 输出控制台结果
 * 5. 生成 JSON 报告
 *
 * 使用：
 *   npm run test:ai-pipeline
 *
 * 环境变量：
 *   BASE_URL=http://localhost:4000
 *   TEST_TOKEN=你的JWT
 */

const fs = require("fs");
const path = require("path");
require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const BASE_URL = process.env.BASE_URL || "http://localhost:4000";
const TOKEN = process.env.TEST_TOKEN || "";
const ENDPOINT = `${BASE_URL}/api/v1/message/debug/test`;

function isAscii(value) {
  return /^[\x00-\x7F]*$/.test(value);
}

function looksLikeJwt(value) {
  return /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+$/.test(value);
}

if (!TOKEN) {
  console.error("❌ 未检测到 TEST_TOKEN，请先在 .env 中配置 TEST_TOKEN");
  process.exit(1);
}

if (!isAscii(TOKEN) || !looksLikeJwt(TOKEN)) {
  console.error("❌ TEST_TOKEN 不是有效 JWT（请不要使用中文占位符）");
  process.exit(1);
}

const testCases = [
  {
    name: "命中 shipping 模板",
    payload: {
      text: "shipping",
      language: "en-US",
      channel: "TIKTOK_SHOP",
    },
    expect: {
      matched: true,
      fallback: false,
    },
  },
  {
    name: "命中 order 模板",
    payload: {
      text: "where is my order",
      language: "en-US",
      channel: "TIKTOK_SHOP",
    },
    expect: {
      matched: true,
      fallback: false,
    },
  },
  {
    name: "命中中文 return 模板",
    payload: {
      text: "我要退货",
      language: "zh-CN",
      channel: "TIKTOK_SHOP",
    },
    expect: {
      matched: true,
      fallback: false,
    },
  },
  {
    name: "未命中规则，触发 AI fallback",
    payload: {
      text: "Can I change bracelet color after ordering?",
      language: "en-US",
      channel: "TIKTOK_SHOP",
    },
    expect: {
      matched: false,
      fallback: true,
    },
  },
  {
    name: "未命中规则，中文 AI fallback",
    payload: {
      text: "手链下单后还能改颜色吗？",
      language: "zh-CN",
      channel: "TIKTOK_SHOP",
    },
    expect: {
      matched: false,
      fallback: true,
    },
  },
];

function now() {
  return new Date().toISOString();
}

function safeString(v) {
  if (v === null || v === undefined) return "";
  return String(v);
}

async function postJson(url, body) {
  const payload = JSON.stringify(body);
  const payloadBytes = new TextEncoder().encode(payload);

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      Authorization: `Bearer ${TOKEN}`,
    },
    body: payloadBytes,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  return {
    ok: res.ok,
    status: res.status,
    data,
  };
}

function evaluateResult(testCase, response) {
  const result = {
    passed: false,
    reasons: [],
  };

  if (!response.ok) {
    result.reasons.push(`HTTP ${response.status}`);
    if (response.data?.message) {
      result.reasons.push(`message: ${response.data.message}`);
    }
    return result;
  }

  const body = response.data || {};
  const normalized =
    body && typeof body.suggestedReply === "object" && body.suggestedReply
      ? body.suggestedReply
      : body;

  const matched = Boolean(normalized?.matched);
  const fallback = safeString(normalized?.fallback).trim();
  const templateId = safeString(normalized?.templateId).trim();
  const suggestedReplyText = safeString(normalized?.suggestedReply).trim();

  if (testCase.expect.matched === true) {
    if (!matched) {
      result.reasons.push("预期 matched=true，但实际不是 true");
    }
    if (!templateId) {
      result.reasons.push("模板命中后 templateId 为空");
    }
    if (!suggestedReplyText) {
      result.reasons.push("模板命中后没有 suggestedReply");
    }
  }

  if (testCase.expect.matched === false) {
    if (matched) {
      result.reasons.push("预期 matched=false，但实际不是 false");
    }
  }

  if (testCase.expect.fallback === true) {
    if (fallback !== "ai") {
      result.reasons.push("预期 fallback=ai，但实际不是 ai");
    }
    if (!suggestedReplyText) {
      result.reasons.push("AI fallback 没有返回 suggestedReply");
    }
  }

  if (testCase.expect.fallback === false) {
    if (fallback === "ai") {
      result.reasons.push("预期不走 AI fallback，但实际走了 ai");
    }
  }

  if (result.reasons.length === 0) {
    result.passed = true;
  }

  return result;
}

function printCaseHeader(name) {
  console.log("\n" + "=".repeat(72));
  console.log(`测试项: ${name}`);
  console.log("=".repeat(72));
}

function printSummary(report) {
  const total = report.results.length;
  const passed = report.results.filter((r) => r.passed).length;
  const failed = total - passed;

  console.log("\n" + "#".repeat(72));
  console.log("测试总结");
  console.log("#".repeat(72));
  console.log(`服务地址: ${report.baseUrl}`);
  console.log(`接口地址: ${report.endpoint}`);
  console.log(`测试时间: ${report.startedAt} ~ ${report.finishedAt}`);
  console.log(`总数: ${total}`);
  console.log(`通过: ${passed}`);
  console.log(`失败: ${failed}`);

  if (failed > 0) {
    console.log("\n失败项:");
    for (const item of report.results.filter((r) => !r.passed)) {
      console.log(`- ${item.name}`);
      for (const reason of item.reasons) {
        console.log(`  • ${reason}`);
      }
    }
  }
}

async function main() {
  const startedAt = now();
  const results = [];

  console.log(`开始测试 AI 客服链路: ${ENDPOINT}`);

  for (const testCase of testCases) {
    printCaseHeader(testCase.name);
    console.log("请求体:");
    console.log(JSON.stringify(testCase.payload, null, 2));

    let response;
    try {
      response = await postJson(ENDPOINT, testCase.payload);
    } catch (error) {
      const failed = {
        name: testCase.name,
        payload: testCase.payload,
        passed: false,
        reasons: [`请求异常: ${error.message}`],
        response: null,
      };
      results.push(failed);
      console.log("请求异常:", error.message);
      continue;
    }

    console.log(`HTTP 状态: ${response.status}`);
    console.log("响应体:");
    console.log(JSON.stringify(response.data, null, 2));

    const evaluation = evaluateResult(testCase, response);
    const record = {
      name: testCase.name,
      payload: testCase.payload,
      passed: evaluation.passed,
      reasons: evaluation.reasons,
      response: response.data,
      status: response.status,
    };

    results.push(record);

    if (evaluation.passed) {
      console.log("结果: ✅ 通过");
    } else {
      console.log("结果: ❌ 失败");
      for (const reason of evaluation.reasons) {
        console.log(`- ${reason}`);
      }
    }
  }

  const finishedAt = now();
  const report = {
    baseUrl: BASE_URL,
    endpoint: ENDPOINT,
    startedAt,
    finishedAt,
    results,
  };

  const reportDir = path.join(process.cwd(), "test-reports");
  if (!fs.existsSync(reportDir)) {
    fs.mkdirSync(reportDir, { recursive: true });
  }

  const fileName = `ai-pipeline-report-${Date.now()}.json`;
  const filePath = path.join(reportDir, fileName);
  fs.writeFileSync(filePath, JSON.stringify(report, null, 2), "utf-8");

  printSummary(report);
  console.log(`\n报告已生成: ${filePath}`);

  const hasFailure = results.some((r) => !r.passed);
  process.exit(hasFailure ? 1 : 0);
}

main().catch((error) => {
  console.error("脚本运行失败:", error);
  process.exit(1);
});