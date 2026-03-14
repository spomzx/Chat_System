# AUTO_REPLY_IMPLEMENTATION.md

> v1.8.1 — Outbound Mock / Sandbox Sender  
> 基线：v1.8 AutoReply Engine 已完成

---

## 1. 功能概述

本模块实现了一套"自动回复发送闭环"，允许在没有真实 TikTok Token 的情况下，
在本地 / 测试环境验证完整的 AutoReply 链路（policyDecision → 发送 → sent=true）。

---

## 2. OUTBOUND_SENDER_MODE 用法

### 环境变量

```
OUTBOUND_SENDER_MODE=real   # 生产默认：使用真实渠道适配器
OUTBOUND_SENDER_MODE=mock   # 本地开发：使用 Sandbox Sender
```

### 行为差异

| 模式   | 适配器         | 访问外网 | 需要 Token | sent 结果 |
|--------|--------------|----------|-----------|-----------|
| `real` | TikTokAdapter | ✓        | ✓ (必须)  | 依赖 TikTok API |
| `mock` | MockAdapter   | ✗        | ✗         | 始终 true（除非 `[mock_fail]`）|

### 生效位置

`ChannelAdapterManager.getAdapter(channel)` — 当 mode=mock 时无论什么渠道都返回 MockAdapter。

---

## 3. Mock Sender 工作方式

**文件：** `src/modules/message/mock.adapter.ts`

发送请求进入 MockAdapter 后：

1. 检查消息文本是否包含 `[mock_fail]`
   - 是 → 返回失败结果（用于测试失败路径）
   - 否 → 生成 `mock_<timestamp>_<random>` 作为 externalMessageId，返回成功

2. 返回结构与真实 ChannelSendResult 接口完全一致：
```json
{
  "ok": true,
  "externalMessageId": "mock_1710000000_a1b2c3",
  "providerResponse": { "provider": "mock", "status": "sent", "sentAt": "..." },
  "rawResponse": { "provider": "mock", "conversationId": "...", "text": "..." }
}
```

---

## 4. 与真实 Sender 的区别

| 维度           | MockAdapter               | TikTokAdapter              |
|--------------|---------------------------|----------------------------|
| externalMessageId | `mock_xxx`           | TikTok 实际消息 ID          |
| provider 字段  | `mock`                    | `tiktok`                   |
| 网络调用        | ✗                         | ✓ 调用 TikTok API           |
| 失败场景        | `[mock_fail]` 关键字       | 网络/Token/权限等真实错误    |
| 适用环境        | 本地开发 / CI / 测试        | 测试环境 / 预发 / 生产       |

---

## 5. AutoReplyLog 字段说明

`auto_reply_log` 表（v1.8.1 新增字段）：

| 字段                | 类型      | 说明                                          |
|-------------------|-----------|-----------------------------------------------|
| `externalMessageId` | VARCHAR | mock 模式: `mock_xxx`；真实模式: TikTok msgId  |
| `provider`          | VARCHAR | `mock` / `tiktok` / `shopify`                |
| `errorMessage`      | TEXT    | 发送失败时的错误描述                           |
| `sentAt`            | DATETIME | 实际发送时间（`sent=true` 时写入）              |

---

## 6. 如何验证 sent=true

### 方法1：运行自动化验证脚本

```bash
cd core
node scripts/test-auto-reply-mainline.mjs
```

预期输出：
```
[SCENARIO] A: 商品送礼问题
  policyDecision: ALLOW ✓
  sent: true ✓
  externalMessageId: mock_1710000000_a1b2c3
  provider: mock
  RESULT: PASS
```

### 方法2：查询数据库

```sql
-- 查看最近 10 条日志
SELECT id, conversationId, policyDecision, sent, externalMessageId, provider, sentAt
FROM auto_reply_log
ORDER BY id DESC
LIMIT 10;
```

### 方法3：前端查看

发送商品相关消息后，对话列表应显示 AI Auto Reply 标识（`rawPayload.autoReply.sent=true`）。

---

## 7. 四个测试场景预期结果

| 场景                        | intent              | policyDecision  | sent  | 说明                       |
|---------------------------|---------------------|-----------------|-------|--------------------------|
| A: 这个手链适合送礼吗      | PRODUCT_KNOWLEDGE   | ALLOW           | true  | mock sender 返回成功        |
| B: 这个会不会掉色           | PRODUCT_KNOWLEDGE   | ALLOW           | true  | mock sender 返回成功        |
| C: TK10001（订单号）        | ORDER               | BLOCK           | false | 订单类拦截，不自动发送       |
| D: 我要投诉你们客服         | COMPLAINT           | HUMAN_REQUIRED  | false | 需人工介入，不自动发送       |

---

## 8. 本地开发推荐 .env 配置

```env
FEATURE_AI_ROUTER=true
FEATURE_AI_REPLY_SUGGESTION=true
FEATURE_AUTO_REPLY=true
OUTBOUND_SENDER_MODE=mock
```

---

## 9. 适用范围

`OUTBOUND_SENDER_MODE=mock` **仅适用于**：

- 本地开发环境
- CI/CD 自动化测试
- 集成测试
- 演示环境

**生产环境必须使用** `OUTBOUND_SENDER_MODE=real`，并配置真实的 TikTok Token。

---

## 10. AutoReply 完整链路图

```
Webhook 入站
    ↓
MessageService.ingestInbound()
    ↓
AiRouterService (FEATURE_AI_ROUTER=true)
    ↓
AiReplySuggestionService (FEATURE_AI_REPLY_SUGGESTION=true)
    ↓
AutoReplyService.tryAutoReply()
    ↓
AutoReplyPolicyService.evaluateAutoReply()
    ↓
  ALLOW → MessageService.sendOutbound()
              ↓
         ChannelAdapterManager.getAdapter(channel)
              ↓ OUTBOUND_SENDER_MODE=mock
         MockAdapter.sendMessage()
              ↓
         { ok: true, externalMessageId: "mock_xxx" }
              ↓
         auto_reply_log: sent=true, provider="mock"
              ↓
         WebSocket 通知前端
```

---

## CHANGELOG

- **v1.8.1**: 新增 MockAdapter、OUTBOUND_SENDER_MODE 环境变量、AutoReplyLog 扩展字段
- **v1.8.0**: AutoReply Engine 基础实现（AutoReplyPolicyService / AutoReplyService）
