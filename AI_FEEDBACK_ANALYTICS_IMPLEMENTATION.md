# AI Feedback Analytics Implementation (v2.1)

## 1) 指标定义

本轮在 ai_reply_feedback 现有记录能力之上，新增一层可运营的反馈分析。

核心指标：

- AI Adoption Rate
- AI Edited Rate
- Thumbs Down Rate
- Human Takeover Rate
- Corrected Rate
- Top Bad Intents
- Top Bad Questions
- Top Knowledge Hints

主要关联数据表：

- ai_reply_feedback
- ai_router_log
- auto_reply_log
- product_knowledge（规则提示辅助）

## 2) 计算公式

### AI Adoption Rate

- adopted / (adopted + edited + rejected)

### AI Edited Rate

- edited / (adopted + edited)

### Thumbs Down Rate

- thumbs_down / (thumbs_up + thumbs_down)

### Human Takeover Rate

- human_takeover / auto_reply_sent

### Corrected Rate

- corrected / auto_reply_sent

说明：

- auto_reply_sent 来自 auto_reply_log.sent=true 的总量
- rate 统一返回 0~1 的小数，dashboard 端格式化为百分比

## 3) badScore 规则

bad-intents 与 bad-questions 都使用同一套简单加权：

- thumbs_down * 1
- edited * 0.5
- human_takeover * 2
- corrected * 2

公式：

- badScore = thumbsDownCount*1 + editedCount*0.5 + humanTakeoverCount*2 + correctedCount*2

## 4) bad-intents / bad-questions / knowledge-hints 生成逻辑

### bad-intents

来源：

- ai_reply_feedback 中的 thumbs_down / edited / human_takeover / corrected

聚合维度：

- sourceIntent
- 如果 sourceIntent 为空，则回退 ai_router_log.detectedIntent

返回字段：

- intent
- thumbsDownCount
- humanTakeoverCount
- correctedCount
- editedCount
- badScore

排序：

- badScore DESC
- 再按 thumbsDownCount DESC

### bad-questions

来源：

- ai_reply_feedback 中的 thumbs_down / edited / human_takeover / corrected

聚合方式：

1. 先用 messageId 关联 ai_router_log
2. 优先读取 ai_router_log.toolInputJson.query
3. 若 query 不存在，则回退 message.displayContentZh / originalContent / text
4. 按 query + intent 聚合负向反馈

返回至少包含：

- query
- intent
- count
- thumbsDownCount
- humanTakeoverCount
- correctedCount

当前实现额外返回：

- editedCount
- badScore

### knowledge-hints

当前只做规则生成，不做 AI 自动分析。

规则优先级：

1. query 反复 matched=false
2. 尺寸类 query 的 edited/corrected 偏高
3. 物流类 query 的 corrected/human_takeover 偏高
4. 材质类 query 的 thumbs_down/edited 偏高
5. 售后类 query 的 human_takeover/corrected 偏高
6. 其它高负反馈 query 给出模板/路由检查建议

辅助判断：

- 通过 query 关键词识别 topic：size / shipping / material / return / general
- 通过 product_knowledge.knowledgeType 判断相关知识是否已存在
- 如果知识存在但仍然高负反馈，则建议“补充/重写/细化”
- 如果知识不存在，则建议“新增 FAQ / 新增知识”

示例输出：

- 尺寸类问题 edited/corrected 较高，建议补充 size 知识和尺寸 FAQ
- 物流类问题 corrected/human_takeover 较高，建议检查 shipping 模板与时效知识
- 某 query 多次 matched=false，建议新增 FAQ 或补齐知识召回词

## 5) Dashboard 新模块说明

在 ai-ops-dashboard.html 中新增 4 组反馈分析模块：

### 模块 1：Feedback Summary

展示：

- Adoption Rate
- Edited Rate
- Thumbs Down Rate
- Human Takeover Rate
- Corrected Rate

并附带一张 Feedback Trend 折线图，展示 adopted / edited / thumbs_down / human_takeover / corrected 的按日趋势。

### 模块 2：Top Bad Intents

表格展示：

- intent
- badScore
- thumbsDownCount
- humanTakeoverCount
- correctedCount
- editedCount

### 模块 3：Top Bad Questions

表格展示最需要优化的问题 Top N。

### 模块 4：Knowledge Hints

列表展示规则生成的知识优化建议：

- intent
- query
- suggestedAction
- reason

## 6) 接口清单

新增接口：

- GET /api/v1/ai-feedback/analytics/summary
- GET /api/v1/ai-feedback/analytics/bad-intents
- GET /api/v1/ai-feedback/analytics/bad-questions
- GET /api/v1/ai-feedback/analytics/knowledge-hints
- GET /api/v1/ai-feedback/analytics/trend

## 7) 下一步如何把分析结果回流到知识优化

本轮不自动改知识库。建议下一轮优先做：

1. 将 bad-questions 与 knowledge-hints 按周生成优化待办清单
2. 给 product_knowledge 增加“最后一次被命中 / 最后一次关联负反馈”观察字段
3. 将高 badScore intent 关联到 reply template 管理页，支持运营手动修订模板