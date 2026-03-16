# RELEASE NOTES v2.2.0

发布日期：2026-03-16

## 新增

- Safety Layer
- SafetyDecision（SAFE / SUGGEST_ONLY / HUMAN_REQUIRED / AUTO_REPLY_BLOCKED）
- Safety Rule Engine
- safety_config 配置
- safety_log 日志
- Safety Dashboard
- Safety APIs

## 变更

- Router 主链路加入 Safety

主链路调整为：

用户消息
-> Router
-> Safety Layer
-> Policy
-> Suggestion / AutoReply / Human

Safety 优先级高于 AutoReplyPolicy：

- HUMAN_REQUIRED：强制转人工，fallbackToHuman=true，禁止 auto reply
- SUGGEST_ONLY：允许 suggestion，禁止 auto reply
- AUTO_REPLY_BLOCKED：禁止 auto reply，允许 suggestion
- SAFE：保持原有流程

## 测试

- 5 个风险场景验证
  - 投诉：HUMAN_REQUIRED
  - 退款：HUMAN_REQUIRED
  - 价格争议：SUGGEST_ONLY
  - 法律/责任：HUMAN_REQUIRED
  - 普通商品问题：SAFE
- npm run build 通过
- start:dev 正常

## 说明

当前工作区已完成 v2.2 Safety Layer 代码与文档更新。

在创建 Git tag 前，必须先将以下变更提交到一个新的 commit，否则 `v2.2.0-stable` 会错误地指向旧的 `v2.1.0-stable` 提交：

- src/modules/safety/*
- src/modules/ai-router/*
- src/app.features.ts
- public/chat.js
- public/ai-ops-dashboard.html
- package.json
- scripts/test-safety-mainline.mjs
- SAFETY_LAYER_IMPLEMENTATION.md
