# AI Router Implementation (v1.6.1)

## 1) Intent 类型

当前采用 Rule-based 分类，支持：

- `PRODUCT_KNOWLEDGE`
- `ORDER_QUERY`
- `HUMAN_AGENT`

判定来源：关键词命中 + 订单号模式识别（例如 `TK10001`）。

## 2) Router 结果结构

统一返回结构如下：

- `detectedIntent`
- `confidenceScore`
- `routeTarget` (`KNOWLEDGE` | `ORDER` | `HUMAN`)
- `toolName`（可选，`knowledge_search` | `order_lookup`）
- `toolInput`
- `toolResult`
- `fallbackToHuman`
- `reason`
- `originalMessage`
- `translatedMessageZh`

该结构可直接供未来 AI 自动回复层、WebSocket 推送或 Console 侧消费。

## 3) Knowledge Tool 如何工作

`knowledge-search.tool.ts` 直接注入并调用 `ProductKnowledgeService.searchKnowledge()`：

- 输入：`query` + 可选 `languageCode`
- 处理：按相关度返回最多 5 条知识
- 输出：
  - `matched`
  - `reason`
  - `data.items[]`（包含 `title`、`languageCode`、`knowledgeType`、`content` 摘要、`score`）

说明：不通过 HTTP 回环调用自身服务。

## 4) Order Tool 如何工作

`order-lookup.tool.ts` 直接注入并调用 `OrderQueryService`：

- 优先从文本提取订单号（`TK\d+`）
- 如果只有模糊语义（如“我的订单在哪里”）但缺少订单号：返回结构化“需要更多信息”
- 若识别到订单号：
  1. 调用 `searchOrders({ orderNumber })`
  2. 单条命中后调用 `getOrderDetail(order.id)` 获取物流
- 输出：
  - `orderNumber`
  - `customerName`
  - `status`
  - `shipment`
  - `trackingNumber`
  - `carrier`

说明：不通过 HTTP 回环调用自身服务。

## 5) 当前 rule-based 实现边界

- 仅使用关键词规则与订单号模式识别，无法处理复杂隐喻与多意图上下文。
- 对中英混合语句可用，但置信度是启发式，不是模型概率。
- 无多轮上下文记忆；只做单轮输入判定。

## 6) 下一步升级到 LLM Router

建议分阶段升级：

1. 保留当前 `AiRouterResult` 结构不变，增加 `classifierProvider` 字段（rule/llm）。
2. 引入 LLM Intent Classifier（函数调用模式），输出同一枚举与置信度。
3. 增加 Router Guardrails：低置信度回退到 rule 或 human。
4. 增加离线评估集（商品问答/订单查询/投诉）进行分类准确率评估。
5. 在不改 tool 接口的前提下接入自动回复层（可控开关）。

## 7) 预留联动位置

未来推荐链路：

`Translation Middleware -> AI Router -> Tool -> Agent/Response`

当前版本已接入真实消息主链路：

`Webhook/Inbound -> UnifiedMessageFlow -> Translation -> AI Router Runtime -> ai_router_log + WebSocket`

说明：本版本仍不自动向客户发消息。

## 8) 主链路执行位置

- 同步翻译路径：`UnifiedMessageFlowService.handleInboundMessage()` 中，消息 `DISPLAY_READY` 后异步触发 `AiRouterRuntimeService.processInboundMessage(messageId)`。
- 异步翻译队列路径：`TranslationWorker.handleTranslateInbound()` 在翻译成功后触发同一 runtime service。
- runtime service 会判断翻译状态是否已准备完毕（避免 queued/pending/translating 状态误触发）。

## 9) FEATURE_AI_ROUTER 说明

- 新增环境开关：`FEATURE_AI_ROUTER`
- 默认：`false`
- `false`：Router 完全不执行，原链路保持不变。
- `true`：入站消息翻译完成后自动执行 Router，并持久化结果与推送事件。

## 10) ai_router_log 表结构

表名：`ai_router_log`

- `id`
- `messageId`
- `conversationId`
- `detectedIntent`
- `confidenceScore`
- `routeTarget`
- `toolName`
- `toolInputJson`
- `toolResultJson`
- `fallbackToHuman`
- `reason`
- `errorMessage`
- `createdAt`

说明：当前版本一条入站消息写一条 router log；失败也会写 error log。

## 11) WebSocket 事件

新增事件：`ai_router_result_ready`

payload 字段：

- `messageId`
- `conversationId`
- `detectedIntent`
- `routeTarget`
- `toolName`
- `fallbackToHuman`
- `reason`
- `toolResultSummary`

用于客服台最小展示与状态联动。

## 12) 三类场景示例

### 商品问题

输入：`这个手链适合送礼吗`

输出关键字段：

- `detectedIntent = PRODUCT_KNOWLEDGE`
- `routeTarget = KNOWLEDGE`
- `toolName = knowledge_search`

### 订单问题

输入：`TK10001`

输出关键字段：

- `detectedIntent = ORDER_QUERY`
- `routeTarget = ORDER`
- `toolName = order_lookup`
- `toolResultSummary` 示例：`TK10001 / DHL / in_transit`

### 人工客服

输入：`我要投诉你们客服`

输出关键字段：

- `detectedIntent = HUMAN_AGENT`
- `routeTarget = HUMAN`
- `fallbackToHuman = true`

## 13) 下一步升级到 AI 建议回复

1. 在不改变现有 `AiRouterResult` 结构的前提下接入 `AI suggestion builder`。
2. 基于 `detectedIntent + toolResult` 生成“客服建议话术”，先只展示在 console，不自动发出。
3. 增加可配置的低置信度策略（直接建议转人工或触发二次分类）。
