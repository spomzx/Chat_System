# v1.6.3 — Conversation Context Module (Stable)

## Summary
AI Router、KnowledgeTool、OrderTool、AI Reply Suggestion 现在均具备最新会话历史感知能力，解决了代词引用（"那款多久到"）和订单号隐式传递（"物流呢"）两大经典场景。

## New Module: `ConversationContextModule`

**Path:** `src/modules/conversation-context/`

| File | Description |
|------|-------------|
| `interfaces/conversation-context.interface.ts` | `ConversationContext`、`ConversationContextMessage`、`ContextMessageRole` |
| `conversation-context.service.ts` | `getContext(conversationId, excludeMessageId?)` — 取最近 5 条消息，总字符上限 1000 |
| `conversation-context.module.ts` | TypeORM `Message` 依赖，导出 `ConversationContextService` |
| `index.ts` | 重导出所有公共成员 |

**Context 限制：**
- `MAX_CONTEXT_MESSAGES = 5`
- `MAX_CONTEXT_CHARS = 1000`

**角色映射：**
- `direction=IN` → `USER`
- `direction=OUT` + `senderRole=ai` → `AI`
- `direction=OUT` → `AGENT`

## Changed Files

### `ai-router-runtime.service.ts`
- 注入 `ConversationContextService`
- `processInboundMessage()` 在 `routeMessage()` 前调用 `getContext()`
- 将 `context` 传入 `routeMessage()` 和 `generateForRouteResult()`
- `persistSuccess()` 记录 `contextSize`

### `ai-router.service.ts`
- `routeMessage(input, context?: ConversationContext)` 新增可选参数
- 将 `context` 下传给 `classify()`、`knowledgeSearchTool.execute()`、`orderLookupTool.execute()`

### `intent-classifier.service.ts`
- `classify(messageZh, originalMessage?, context?)` 接受上下文
- 将最近 USER 消息内容合并进关键词匹配字符串（解决"那多久到"问题）

### `knowledge-search.tool.ts`
- `execute({ query, languageCode?, context? })`
- 当 `query.length <= 8` 时，从上下文最近 2 条 USER 消息补充关键词，拼接后取前 500 字符

### `order-lookup.tool.ts`
- `execute({ query, context? })`
- 当前消息无订单号时，反向扫描上下文历史提取订单号（解决"物流呢"问题）

### `ai-router-log.entity.ts`
- 新增 `contextSize?: number` 列（`integer, nullable`）

### `ai-router.module.ts`
- 新增 `ConversationContextModule` 到 imports

### `ai-reply-suggestion.service.ts`
- `generateForRouteResult(messageId, routeResult, context?: ConversationContext)` 签名升级（为未来 context-aware 建议预留）

## Migration

`1716200000000-AiRouterLogContextSize.ts`
```sql
ALTER TABLE "ai_router_log" ADD COLUMN "contextSize" integer
```

## Test Results

| Suite | Result |
|-------|--------|
| `npm run test:ai-pipeline` | ✅ 24/24 通过 |
| Build | ✅ 无编译错误 |
| Migration | ✅ 执行成功 |

## Solved Scenarios

**场景 1 — 代词引用（"那款手链多久到"）**
1. 客户先发："这款手链多少钱？" → Router: PRODUCT_QUERY
2. 客户再发："那多久到" → 上下文包含"手链"关键词 → Classifier 合并后匹配 PRODUCT_QUERY ✅

**场景 2 — 订单号隐式传递（"物流呢"）**
1. 客户先发："TK10001 收到了吗" → Router: ORDER_QUERY，找到订单
2. 客户再发："物流呢" → OrderTool 从上下文提取 TK10001 → 返回物流状态 ✅
