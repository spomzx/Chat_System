# AI_OPS_DASHBOARD_IMPLEMENTATION.md

> v1.9 - AI Customer Service Operations Dashboard

## 1) Dashboard 页面

页面文件:

- public/ai-ops-dashboard.html

模块说明:

- 总体统计卡片
  - Total Messages
  - AI Auto Reply Sent
  - AI Blocked
  - Human Required
  - Last 24h Sent
- 自动回复趋势（Line Chart）
- Intent 分布（Bar Chart）
- 自动回复成功率（sent / allow）
- 最近自动回复日志
- 失败原因统计
- Top 问题

前端实现:

- 纯 HTML + 原生 JS
- 图表库: Chart.js
- 数据通过现有 JWT 鉴权接口拉取

## 2) API 清单

### GET /api/v1/auto-reply/stats

用途:

- Dashboard 总体统计

返回字段:

- totalMessages
- totalLogs
- allowCount
- blockCount
- humanRequiredCount
- sentCount
- recent24hSentCount

### GET /api/v1/auto-reply/logs?limit=20&page=1

用途:

- 最近自动回复日志表格

### GET /api/v1/auto-reply/trend

用途:

- 最近 24 小时自动回复趋势

返回示例:

[
  { "hour": "00", "sent": 2 },
  { "hour": "01", "sent": 5 }
]

计算方式:

1. 构造最近 24 个整点桶
2. 查询 sent=true 且 createdAt 在 24 小时窗口内的日志
3. 按小时聚合计数并回填到桶

### GET /api/v1/auto-reply/error-stats

用途:

- 失败原因统计

统计方式:

- 对 auto_reply_log.errorMessage 做非空过滤
- 按 errorMessage 分组并计数
- 按 count 倒序

返回示例:

[
  { "error": "TIKTOK_ACCESS_TOKEN_NOT_CONFIGURED", "count": 42 },
  { "error": "NETWORK_ERROR", "count": 5 }
]

### GET /api/v1/ai-router/intent-stats

用途:

- Top Intent 柱状图

统计方式:

- ai_router_log.detectedIntent 非空
- 按 detectedIntent 分组计数
- 按 count 倒序

返回示例:

[
  { "intent": "PRODUCT_KNOWLEDGE", "count": 312 },
  { "intent": "ORDER_QUERY", "count": 204 }
]

### GET /api/v1/ai-router/top-questions

用途:

- Top 问题列表（可选增强）

统计方式:

- 读取最近 N 条 ai_router_log.toolInputJson
- 解析 query 字段
- 按 query 文本计数并排序

## 3) 索引优化

新增迁移:

- src/migrations/1721000000000-AutoReplyLogOpsIndexes.ts

新增索引:

- IDX_auto_reply_log_createdAt
- IDX_auto_reply_log_intent
- IDX_auto_reply_log_sent

目标:

- 提升趋势统计、intent 过滤、sent 条件统计性能

## 4) 限制范围

本轮仅实现运营可视化最小可用版本，不包含:

- AI 评分系统
- LLM 质量评估
- BI 系统
- 权限系统
- 多租户
