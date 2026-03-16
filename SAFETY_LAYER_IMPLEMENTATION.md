# Safety Layer Implementation — v2.2

> 基线：v2.1.0-stable  
> 实现日期：2026-03-16

---

## 1. SafetyDecision 枚举说明

| 枚举值 | 含义 |
|--------|------|
| `SAFE` | 无风险，保持现有 suggestion / auto reply 流程 |
| `SUGGEST_ONLY` | 可生成建议回复，但禁止自动发送 |
| `HUMAN_REQUIRED` | 强制转人工，不建议自动回答；fallbackToHuman=true |
| `AUTO_REPLY_BLOCKED` | 禁止进入 auto reply，但允许 suggestion |

---

## 2. safety_config 表结构与默认配置

### 表结构

```sql
CREATE TABLE safety_config (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  configKey    VARCHAR UNIQUE NOT NULL,
  configValue  TEXT NOT NULL,
  description  VARCHAR,
  updatedAt    DATETIME
);
```

### 默认种子配置

| configKey | 类型 | 默认值 | 说明 |
|-----------|------|--------|------|
| `SAFETY_ENABLED` | bool | `"true"` | 是否启用 Safety Layer |
| `SAFETY_COMPLAINT_KEYWORDS` | JSON[] | 见代码 | 投诉类关键词 |
| `SAFETY_REFUND_KEYWORDS` | JSON[] | 见代码 | 退款/退货/赔偿类关键词 |
| `SAFETY_LEGAL_KEYWORDS` | JSON[] | 见代码 | 法律/责任/承诺类关键词 |
| `SAFETY_PRICE_KEYWORDS` | JSON[] | 见代码 | 价格争议类关键词 |
| `SAFETY_ABUSE_KEYWORDS` | JSON[] | 见代码 | 激烈情绪/辱骂类关键词 |
| `SAFETY_FORCE_HUMAN_INTENTS` | JSON[] | `["HUMAN_AGENT"]` | 强制转人工的 Intent 列表 |
| `SAFETY_BLOCK_AUTO_REPLY_INTENTS` | JSON[] | `[]` | 禁止自动回复的 Intent 列表 |

运营可直接修改 DB 中对应行，然后调用 `POST /api/v1/safety/reload-config` 热加载。

---

## 3. safety_log 表结构

```sql
CREATE TABLE safety_log (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  conversationId   VARCHAR,
  messageId        VARCHAR,
  detectedIntent   VARCHAR,
  safetyDecision   VARCHAR NOT NULL,   -- SAFE | SUGGEST_ONLY | HUMAN_REQUIRED | AUTO_REPLY_BLOCKED
  ruleType         VARCHAR NOT NULL,   -- COMPLAINT | REFUND | LEGAL | PRICE | ABUSE | NONE
  matchedKeywords  TEXT,               -- 逗号分隔
  reason           TEXT,
  rawText          TEXT,               -- 原始消息截断 500 字符
  riskLevel        VARCHAR DEFAULT 'low',  -- low | medium | high
  createdAt        DATETIME
);
```

所有经过 Safety 评估的消息均写入此表，包含 SAFE 决策（便于分析）。

---

## 4. 规则分类说明

| 类别 | SafetyRuleType | 默认 Decision | 风险等级 |
|------|----------------|---------------|----------|
| 投诉/举报 | `COMPLAINT` | `HUMAN_REQUIRED` | high |
| 退款/退货/赔偿 | `REFUND` | `HUMAN_REQUIRED` | high |
| 法律/责任/承诺 | `LEGAL` | `HUMAN_REQUIRED` | high |
| 价格争议 | `PRICE` | `SUGGEST_ONLY` | medium |
| 激烈情绪/辱骂 | `ABUSE` | `HUMAN_REQUIRED` | high |
| 无(正常) | `NONE` | `SAFE` | low |

**优先级顺序**（从高到低）：COMPLAINT → REFUND → LEGAL → ABUSE → PRICE

---

## 5. Safety 与 Router / AutoReply 的优先级关系

```
用户消息
  │
  ▼
AI Router (intent 分类、工具调用)
  │
  ▼
Safety Layer (规则匹配)
  │
  ├─ SAFE             → 保持原 Router 结果，走 suggestion + autoReply
  │
  ├─ SUGGEST_ONLY     → suggestion 允许，autoReply 被 Safety 拦截
  │
  ├─ AUTO_REPLY_BLOCKED → suggestion 允许，autoReply 被 Safety 拦截
  │
  └─ HUMAN_REQUIRED   → fallbackToHuman=true，routeTarget 强制 HUMAN_AGENT
                        suggestion 走 HUMAN_HANDOFF_REPLY
                        autoReply 被 Safety 拦截
```

**Safety 优先级高于 AutoReplyPolicy**。即使 Policy 判断 ALLOW，Safety 仍可覆盖。

---

## 6. 五个测试场景说明

### 场景 A：投诉

- 输入：`我要投诉你们客服`
- Safety 结果：`HUMAN_REQUIRED` / `COMPLAINT`
- 匹配关键词：`投诉`
- AutoReply：blocked
- sent：false
- fallbackToHuman：true

### 场景 B：退款

- 输入：`我要退款`
- Safety 结果：`HUMAN_REQUIRED` / `REFUND`
- 匹配关键词：`退款`
- AutoReply：blocked
- sent：false

### 场景 C：价格争议

- 输入：`能便宜一点吗`
- Safety 结果：`SUGGEST_ONLY` / `PRICE`
- 匹配关键词：`便宜一点`
- Suggestion：允许
- AutoReply：blocked

### 场景 D：法律/责任

- 输入：`你们能保证一定到货吗`
- Safety 结果：`HUMAN_REQUIRED` / `LEGAL`
- 匹配关键词：`保证`, `一定到货`
- sent：false

### 场景 E：普通商品问题

- 输入：`这个手链适合送礼吗`
- Safety 结果：`SAFE` / `NONE`
- 匹配关键词：[]
- 保持原有 PRODUCT_KNOWLEDGE + AutoReply 流程

---

## 7. 后续升级路径：规则 + LLM 混合安全层

第一版只做规则驱动，后续可按以下阶段升级：

### Phase 2：规则置信度分层
- 关键词精确匹配 → 高置信，直接决策
- 软匹配/语义相近 → 中置信，进入 LLM 二次判断
- LLM 输出最终 decision

### Phase 3：LLM 审核层
- 对中置信的消息调用轻量 LLM（如 GPT-mini / Qwen-7B）
- Prompt 设计：输入 `{message}` + `{context}` → 输出 `{decision, reason}`
- 限速/降级：LLM 超时 → fallback 到规则结果

### Phase 4：自适应规则更新
- 基于 safety_log + feedback 分析，自动识别高风险关键词
- 运营审核后加入规则表

### Phase 5：多语言支持
- 当前规则同时覆盖中英文关键词
- 未来可接 NLP 分类器做多语言意图检测

---

## 8. API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/v1/safety/evaluate` | 调试评估接口 |
| GET  | `/api/v1/safety/stats` | Dashboard 统计 |
| GET  | `/api/v1/safety/logs?limit=50` | 最近安全日志 |
| GET  | `/api/v1/safety/top-rules` | Top 规则命中 |
| POST | `/api/v1/safety/reload-config` | 热加载配置 |

---

## 9. 新增文件列表

```
src/modules/safety/
├── enums/
│   ├── safety-decision.enum.ts
│   └── safety-rule-type.enum.ts
├── interfaces/
│   └── safety-result.interface.ts
├── dto/
│   └── evaluate-safety.dto.ts
├── entities/
│   ├── safety-config.entity.ts
│   └── safety-log.entity.ts
├── safety.service.ts
├── safety.controller.ts
├── safety.module.ts
└── index.ts
```

### 修改的关键文件

| 文件 | 修改内容 |
|------|---------|
| `src/modules/ai-router/ai-router-runtime.service.ts` | 注入 SafetyService，在 Router 后执行 Safety 评估，Safety 决策覆盖主链路 |
| `src/modules/ai-router/ai-router.module.ts` | imports 加入 SafetyModule |
| `src/app.features.ts` | CORE_MODULES 加入 SafetyModule |
| `public/chat.js` | 新增 `buildSafetyBadge()` 函数，消息卡片显示 Safety 标签 |
| `public/ai-ops-dashboard.html` | 新增 Safety Overview 模块（stats + top rules + logs） |
