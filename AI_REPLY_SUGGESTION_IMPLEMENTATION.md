# AI Reply Suggestion Implementation (v1.6.2)

## 1) Suggestion 结果结构

统一 suggestion result 包含：

- `messageId`
- `conversationId`
- `detectedIntent`
- `routeTarget`
- `suggestionType`
- `suggestionTextZh`
- `suggestionTextUserLang`
- `targetLanguage`
- `suggestionConfidence`
- `generatedBy`
- `reason`
- `createdAt`

## 2) 三类模板策略

### 商品知识类

基于 Router 的 `PRODUCT_KNOWLEDGE` 结果和 knowledge tool 的首条结果：

- 按 `knowledgeType` 选择模板
- 当前覆盖：`description`、`shipping`、`return_policy`、`material`、`faq`
- 没有命中知识时使用通用 fallback 模板

### 订单类

基于 `ORDER_QUERY` 结果：

- 如果已命中订单：生成包含订单号、承运商、物流状态、运单号的中文建议回复
- 如果信息不足：生成“需要订单号或手机号”的补充信息模板

### 转人工类

基于 `HUMAN_AGENT` 结果：

- 生成礼貌致歉 + 转人工跟进的模板回复

## 3) 与 Router 的关系

执行链路：

`Translation -> AI Router -> Tool Result -> AI Reply Suggestion`

AI Reply Suggestion 依赖 Router 的 `detectedIntent`、`routeTarget` 与 `toolResult`，本身不重新做意图分类。

## 4) 与 Translation Middleware 的关系

建议回复中文文本 `suggestionTextZh` 生成后，会调用现有 `TranslationService.translate()` 生成 `suggestionTextUserLang` 预览：

- 源语言固定为 `zh-CN`
- 目标语言优先使用 `conversation.primaryLanguage`
- fallback 到 `conversation.lastDetectedLanguage`
- 如果没有目标语言，只返回中文建议

## 5) 前端一键填入逻辑

客服台收到 `ai_reply_suggestion_ready` 后：

- 在对应消息卡片下展示 suggestion 卡片
- 点击“一键填入”按钮后
- 将 `suggestionTextZh` 写入当前回复输入框
- 不自动发送，仍需客服手动点击发送

## 6) 当前边界

- 当前只做模板式建议回复
- 不自动发送给客户
- 不引入真实 LLM
- 不做多轮上下文记忆
- 用户语言文本只作为预览，不作为自动出站消息
