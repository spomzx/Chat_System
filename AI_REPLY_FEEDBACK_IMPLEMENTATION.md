# AI Reply Feedback Implementation (v2.0)

## 1) ai_reply_feedback 表结构

表名：ai_reply_feedback

- id
- conversationId
- messageId
- sourceType
- sourceId
- feedbackType
- originalSuggestionText
- finalSentText
- diffRatio
- sourceIntent
- operatorType
- operatorId
- reason
- createdAt

说明：

- sourceType: suggestion / auto_reply
- sourceId: suggestion 对应 ai_reply_suggestion.id，auto_reply 对应 auto_reply_log.id
- sourceIntent: 为 top-problems 统计预留，来源于 detectedIntent / intent

## 2) feedbackType 枚举

- adopted
- edited
- rejected
- thumbs_up
- thumbs_down
- human_takeover
- corrected

## 3) adopted / edited 判定逻辑

入口：

- 客服台点击“一键填入”后再发送
- 后端在 console reply 成功后读取 aiSuggestionContext

判定方法：

1. 取 originalSuggestionText 与 finalSentText
2. 进行最小 Levenshtein 归一化差异计算，返回 0~1 的 diffRatio
3. 规则：
   - diffRatio < 0.15 => adopted
   - diffRatio >= 0.15 => edited

## 4) thumbs_up / thumbs_down 用法

前端在 AI Suggestion 卡片上新增：

- 👍
- 👎

点击后调用：

- POST /api/v1/ai-feedback

最小请求字段：

- conversationId
- messageId
- sourceType=suggestion
- sourceId
- feedbackType=thumbs_up / thumbs_down

## 5) human_takeover / corrected 逻辑

入口：

- AutoReply 已发送成功
- 在短时间窗口（默认 5 分钟）内，同 conversation 又出现人工发送

判定方法：

1. 查最近 sent=true 的 auto_reply_log
2. 比较 auto_reply_log.replyText 与人工最终发送文本
3. 规则：
   - diffRatio >= 0.15 => corrected
   - 其他 => human_takeover

## 6) 统计接口说明

### POST /api/v1/ai-feedback

创建显式反馈。

### GET /api/v1/ai-feedback/stats

返回：

- totalFeedback
- adoptedCount
- editedCount
- rejectedCount
- thumbsUpCount
- thumbsDownCount
- humanTakeoverCount
- correctedCount

### GET /api/v1/ai-feedback/by-message/:messageId

返回指定消息的反馈记录列表。

### GET /api/v1/ai-feedback/trend

支持：

- granularity=day|hour
- days
- hours

返回每个 bucket 的 adopted / edited / thumbsUp / thumbsDown / humanTakeover / corrected 计数。

### GET /api/v1/ai-feedback/top-problems

返回三组 intent TopN：

- thumbsDown
- corrected
- humanTakeover

## 7) 下一步如何利用反馈优化 suggestion / auto reply

建议下一轮：

1. 按 intent + knowledgeType + templateType 聚合 adopted / edited / thumbs_down
2. 引入 rejected 自动落库与超时未采纳分析
3. 将高 corrected / human_takeover 场景接入 AI Ops Dashboard 告警卡片