# AUTO_REPLY_ADMIN_IMPLEMENTATION.md

> v1.8.2 - AutoReply Admin Console

## 1) auto_reply_config 表结构

表名: auto_reply_config

- id (INTEGER, PK, 自增)
- configKey (VARCHAR, UNIQUE, 配置键)
- configValue (TEXT, 配置值，string/json)
- description (VARCHAR, 可选描述)
- updatedAt (DATETIME)

迁移文件:

- src/migrations/1720000000000-AutoReplyConfig.ts

## 2) 配置项说明

- AUTO_REPLY_ENABLED: 全局开关
- AUTO_REPLY_CONFIDENCE_THRESHOLD: 最低置信度阈值
- AUTO_REPLY_COOLDOWN_SECONDS: 同会话冷却秒数
- AUTO_REPLY_MAX_PER_CONVERSATION: 同会话最大自动回复次数
- AUTO_REPLY_ALLOWED_INTENTS: 允许意图列表
- AUTO_REPLY_BLOCKED_INTENTS: 阻止意图列表
- AUTO_REPLY_WHITELIST_CONVERSATIONS: 会话白名单
- AUTO_REPLY_BLACKLIST_CONVERSATIONS: 会话黑名单
- AUTO_REPLY_ALLOWED_CHANNELS: 渠道白名单
- AUTO_REPLY_BLOCKED_CHANNELS: 渠道黑名单

## 3) AutoReplyPolicyService 如何读取配置

入口:

- AutoReplyConfigService.getConfig()

策略顺序:

1. 全局开关 AUTO_REPLY_ENABLED=false -> BLOCK
2. 会话黑名单命中 -> BLOCK
3. 存在会话白名单且当前会话不在其中 -> BLOCK
4. 渠道黑名单命中 -> BLOCK
5. 存在渠道白名单且当前渠道不在其中 -> BLOCK
6. 意图黑名单命中 -> BLOCK
7. 存在意图白名单且当前意图不在其中 -> BLOCK
8. HUMAN_AGENT -> HUMAN_REQUIRED
9. confidenceScore < 阈值 -> BLOCK
10. toolResult.matched=false -> BLOCK
11. 冷却时间内已 sent=true -> BLOCK
12. 同会话 sent 次数达到上限 -> BLOCK
13. 其他通过 -> ALLOW

## 4) auto-reply-admin.html 用法

页面:

- public/auto-reply-admin.html

能力:

- 配置全局开关
- 编辑阈值/冷却/会话上限
- 编辑意图和渠道白名单/黑名单
- 编辑 conversation 白名单/黑名单
- 查看统计卡片
- 查看最近 auto_reply_log

说明:

- 使用现有 JWT（Bearer token / cookie）访问 API
- 列表输入使用逗号分隔，保存时转换为数组

## 5) /config /logs /stats 接口说明

控制器:

- src/modules/auto-reply/auto-reply-admin.controller.ts

接口:

- GET /api/v1/auto-reply/config
  - 返回 config（解析后）和 rows（原始 key-value）
- PUT /api/v1/auto-reply/config
  - 按传入字段局部更新配置
- GET /api/v1/auto-reply/logs?limit=20&page=1
  - 返回最近日志与分页信息
- GET /api/v1/auto-reply/stats
  - 返回 totalLogs / allowCount / blockCount / humanRequiredCount / sentCount / recent24hSentCount

## 6) 默认配置值

- AUTO_REPLY_ENABLED = false
- AUTO_REPLY_CONFIDENCE_THRESHOLD = 0.75
- AUTO_REPLY_COOLDOWN_SECONDS = 30
- AUTO_REPLY_MAX_PER_CONVERSATION = 3
- AUTO_REPLY_ALLOWED_INTENTS = ["PRODUCT_KNOWLEDGE"]
- AUTO_REPLY_BLOCKED_INTENTS = ["ORDER_QUERY", "HUMAN_AGENT"]
- AUTO_REPLY_WHITELIST_CONVERSATIONS = []
- AUTO_REPLY_BLACKLIST_CONVERSATIONS = []
- AUTO_REPLY_ALLOWED_CHANNELS = []
- AUTO_REPLY_BLOCKED_CHANNELS = []

## 7) 后续如何接入运营面板

建议下一步:

1. 将当前页面 API 抽象成统一 Admin SDK
2. 增加配置变更审计日志（谁、何时、改了什么）
3. 增加配置草稿/发布流程，避免线上误操作
