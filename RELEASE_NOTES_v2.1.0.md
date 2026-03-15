# RELEASE NOTES

## 版本号

v2.1.0-stable

## 发布日期

2026-03-14

## 核心模块

- AI Router
- Product Knowledge
- AI Reply Suggestion
- AutoReply Engine
- AutoReply Admin Console
- AI Ops Dashboard
- AI Reply Feedback
- Feedback Analytics

## 新增能力

Feedback Analytics：

1. AI Adoption Rate
2. AI Edited Rate
3. Thumbs Up / Down 分析
4. Human Takeover Rate
5. Corrected Rate
6. Top Bad Intents
7. Top Bad Questions
8. Knowledge Optimization Hints
9. Feedback Trend

## 新增接口

- GET /api/v1/ai-feedback/analytics/summary
- GET /api/v1/ai-feedback/analytics/bad-intents
- GET /api/v1/ai-feedback/analytics/bad-questions
- GET /api/v1/ai-feedback/analytics/knowledge-hints
- GET /api/v1/ai-feedback/analytics/trend

## Dashboard 更新

新增模块：

- Feedback Summary
- Feedback Trend
- Top Bad Intents
- Top Bad Questions
- Knowledge Hints

## 数据库涉及表

- products
- product_knowledge
- product_knowledge_chunk
- ai_router_log
- auto_reply_log
- auto_reply_config
- ai_reply_feedback

## 系统能力总结

系统已经具备完整 AI 客服基础能力：

用户消息
-> Router
-> Tool (Knowledge / Order)
-> AI Suggestion
-> AutoReply Policy
-> AutoReply
-> Feedback
-> Analytics
-> Dashboard

## 回滚到 v2.1.0-stable

```bash
git checkout v2.1.0-stable
```

或：

```bash
git reset --hard v2.1.0-stable
```
