# 客服系统

## 项目介绍

这是一个客服系统，支持实时通信功能，后端统一为 NestJS。

当前 MVP 默认仅启用核心客服能力（认证、会话、消息、渠道、Webhook、翻译、WebSocket、健康检查）。
管理类能力通过 feature flag 按需启用，默认关闭（如 agent/order/dashboard/analytics/logs/data-export）。

当前前端为 Console MVP（多页面控制台），主入口页面为：
- `auth.html`
- `chat.html`
- `channel-settings.html`
- `auto-reply.html`

## v1.5 Order System

订单查询系统采用 feature flag 按需启用：

- `.env` 中设置 `FEATURE_ORDER=true`
- 详细实现见 `ORDER_SYSTEM_IMPLEMENTATION.md`

## v1.6 AI Router / Reply Suggestion

本轮新增两层可独立开关的增强能力：

- `FEATURE_AI_ROUTER=true`：入站消息翻译完成后，执行规则式意图识别与工具路由
- `FEATURE_AI_REPLY_SUGGESTION=true`：在 AI Router 产出结果后，生成模板式中文建议回复和用户语言预览

当前边界：

- 不自动发送回复
- 不引入真实 LLM
- 客服台只提供展示与“一键填入”输入框

详细实现说明见：

- `AI_ROUTER_IMPLEMENTATION.md`
- `AI_REPLY_SUGGESTION_IMPLEMENTATION.md`

## v1.1 Console MVP

本轮 `chat.html` 已升级为乐聊式客服工作台 MVP，目标是直接复用现有后端主链路，而不是重写消息与翻译能力。

当前页面能力：

- 左栏会话列表：支持搜索、渠道筛选、状态筛选、未读高亮、最近消息预览
- 中栏双语消息区：入站消息展示原文与中文，出站消息展示中文原文与用户语言译文
- 右栏客户信息：展示客户基础字段、语言与翻译策略、当前会话属性
- 回复框：客服输入中文，通过 `UnifiedMessageFlowService.handleAgentReply()` 主链路发送
- 实时更新：通过 Socket.IO `chat` namespace 接收会话与消息状态变化

新增控制台接口：

- `GET /api/v1/console/conversations`
- `GET /api/v1/console/conversations/:id`
- `POST /api/v1/console/conversations/:id/reply`

前端模块拆分：

- `public/js/chat-app.js`：页面编排、事件绑定、数据刷新
- `public/js/chat-api.js`：控制台接口调用
- `public/js/chat-ws.js`：WebSocket 连接与房间订阅
- `public/js/chat-render.js`：会话、消息、侧栏渲染
- `public/js/chat-state.js`：页面状态管理
- `public/chat-console.css`：控制台专用样式

登录后直接访问 `http://localhost:4000/chat.html` 即可进入客服工作台。

后续建议将 console 收敛为单一前端应用（SPA），本阶段保持现有页面与路径兼容。

## v1.3 TikTok Channel Integration

本轮将 TikTok 作为首个真实渠道接入，沿用既有统一能力：

- Unified Message Flow
- Translation Middleware
- Redis + BullMQ queue
- v1.2 console stability

### TikTok 入站路径

1. `POST /api/v1/webhook/tiktok/message`（兼容保留 `/api/v1/webhook/webhook/tiktok`）
2. `TikTokWebhookAdapter` 归一化为 `UnifiedInboundMessage`
3. `UnifiedMessageFlowService.handleInboundMessage()`
4. Conversation 归并 + message 入库 + translation queue + websocket
5. `/chat.html` 显示原文/中文

### TikTok 出站路径

1. 客服台中文回复
2. `handleAgentReply()`
3. 翻译中台翻译为用户语言
4. `queueSendJob()`
5. `MessageSendWorker` -> `ChannelAdapterManager` -> `TikTokAdapter`
6. `TikTokMessageSender`（`real` 或 `mock`）执行发送
7. 状态更新为 `SENT/FAILED` 并通过 `message_status_changed` websocket 推送

### 出站队列 payload（v1.3 phase-2）

`queueSendJob()` 在 `FEATURE_SEND_QUEUE=true` 时会将任务推入 `MESSAGE_SEND_QUEUE`（`message_send_queue`）：

- `messageId`
- `outboundMessage`（完整 `UnifiedOutboundMessage`）
- `requestedAt`

worker 消费 `send_outbound_message` 后按 `channelType` 路由适配器，并回写：

- `status`: `SENDING -> SENT/FAILED`
- `isSentSuccess`
- `sentAt`（成功时）
- `errorMessage`（失败时）

### Channel Account（channel_account）

新增 `channel_account`（最小账号模型）用于 TikTok 通道账号落库：

- `id`
- `channelType`
- `accountName`
- `externalAccountId`
- `shopId`
- `status`
- `accessToken`
- `tokenMetadataJson`
- `metadataJson`
- `createdAt`
- `updatedAt`

当前支持通过 env + 自动落库方式完成少量账号接入，后续可扩展多店铺授权中心。

### TikTok 环境变量

- `TIKTOK_WEBHOOK_SECRET`
- `TIKTOK_ACCESS_TOKEN`
- `TIKTOK_APP_KEY`
- `TIKTOK_APP_SECRET`
- `TIKTOK_API_BASE_URL`
- `TIKTOK_SEND_PATH`
- `TIKTOK_SENDER_MODE`（`real` / `mock`）
- `TIKTOK_DEFAULT_ACCOUNT_NAME`
- `TIKTOK_DEFAULT_EXTERNAL_ACCOUNT_ID`

### 本地验证建议（出站链路）

推荐验证开关：

- `FEATURE_SEND_QUEUE=true`
- `FEATURE_TRANSLATION_QUEUE=false`（本轮用于稳定串行验证翻译完成后再入发送队列）
- `QUEUE_LOCAL_MODE=true`（本机无 Redis 时启用内存队列模拟，保留 queue->worker->sender 链路）
- `TIKTOK_SENDER_MODE=mock`（本地无需真实 TikTok 凭证即可验证链路）

mock sender 行为：

- 默认返回成功并生成 `fake externalMessageId`
- 若消息文本包含 `[mock_fail]`（或 metadata 指定 `mockSendFailure=true`）返回失败

可复现场景：

1. 正常文本发送，观察 `SENDING -> SENT`
2. 带 `[mock_fail]` 发送，观察 `SENDING -> FAILED`
3. 通过 `/chat.html` 与 websocket 观察 `message_status_changed` 状态同步

说明：敏感 token 不会写死在代码中，默认从环境变量读取。

### 当前限制

- 优先支持文本消息
- 附件/图片/文件为基础字段预留与透传，后续可扩展更完整媒体处理

## 架构分层（蓝图）

- `src/core`：基础抽象与接口
- `src/modules`：业务域模块
- `src/modules/chat-domain`：聊天主域聚合入口
- `src/channels`：渠道抽象与适配器预留
- `src/ai`：AI 抽象层与用例骨架
- `src/infra`：基础设施实现层
- `src/shared`：共享常量与工具

说明：本轮以“骨架 + 聚合 + 兼容导出”为主，不做推倒重写。

## 技术栈

- Node.js 18+
- Socket.IO
- NestJS
- TypeScript
- PostgreSQL / SQLite
- RabbitMQ
- Redis
- Docker
- Docker Compose

## 安装依赖

```bash
npm install
```

## 配置环境变量

复制 `.env.example` 文件并重命名为 `.env`，然后根据需要修改配置：

```bash
cp .env.example .env
```

## 启动服务器

### 开发模式（NestJS，自动重启）

```bash
npm run dev
```

### 生产模式

```bash
npm start
```

### 启动 NestJS 服务器

```bash
npm run start:dev
```

### Windows 一键启动（双击）

可直接双击 `start-local-server.bat`，会自动检查构建并启动服务（http://localhost:4000）。

## 访问地址

- NestJS 服务器：http://localhost:4000
- API文档（Swagger）：http://localhost:4000/api/docs
- RabbitMQ管理界面：http://localhost:15672 (guest/guest)
- Grafana监控面板：http://localhost:3000 (admin/admin)

## 目录结构

- `public/` - 静态文件目录
- `src/` - NestJS 源代码目录
- `package.json` - 项目配置和依赖
- `.env.example` - 环境变量示例
- `Dockerfile` - Docker容器构建配置
- `docker-compose.yml` - Docker Compose多服务编排
- `nginx.conf` - Nginx反向代理配置
- `prometheus.yml` - Prometheus监控配置
- `logstash.conf` - Logstash日志处理配置
- `init-db.sql` - 数据库初始化脚本

## 功能说明

- 支持 WebSocket 实时通信
- 静态文件服务
- 基本的消息广播功能
- 登录系统
- 消息管理
- 对话管理
- 渠道绑定管理（渠道设置）
- 管理面板仪表板
- 消息队列集成（RabbitMQ）
- 监控和告警系统
- API版本控制
- 统一错误处理
- 速率限制
- 健康检查
- 缓存管理
- 结构化日志记录
- Sentry错误监控

## Product Knowledge v1.1 Pro

商品知识库升级为多语言知识中台，采用 3 张表：

- `product_catalog`：商品目录信息（名称、SKU、渠道、类目）
- `product_knowledge`：知识条目（语言、问题、答案、标签）
- `product_knowledge_chunk`：自动切分后的 chunk（用于后续向量检索/RAG）

支持语言：`zh-CN`、`en`、`th`、`ms`、`vi`。

主要接口（需 JWT）：

- `POST /api/v1/product-knowledge/catalogs`
- `GET /api/v1/product-knowledge/catalogs`
- `PUT /api/v1/product-knowledge/catalogs/:id`
- `DELETE /api/v1/product-knowledge/catalogs/:id`
- `POST /api/v1/product-knowledge`
- `GET /api/v1/product-knowledge`
- `PUT /api/v1/product-knowledge/:id`
- `DELETE /api/v1/product-knowledge/:id`
- `POST /api/v1/product-knowledge/search`
- `POST /api/v1/product-knowledge/retrieve`

迁移文件：`src/migrations/1711000000000-ProductKnowledgePro.ts`（PostgreSQL 专用，非 postgres 环境自动跳过）。

## Unified Message Session Flow

系统已完成统一消息会话主链路收口，Webhook/Conversation/Message/Translation/WebSocket 已接入统一编排。

当前关键能力：

- 所有渠道入站消息先归一化为 `UnifiedInboundMessage`
- 所有客服出站消息先归一化为 `UnifiedOutboundMessage`
- 会话归并统一由 `ConversationResolverService` 执行
- 消息状态统一由 `UnifiedMessageFlowService.markMessageStatus()` 管理
- 翻译触发和 websocket 可展示推送统一挂载在主链路

后续可以无痛升级为异步队列版本（翻译队列、发送队列、AI队列），当前服务已预留 `queueTranslationJob()` / `queueSendJob()` 方法边界。

## Translation Middleware

系统当前已具备自动翻译回复中台能力，翻译逻辑统一挂载到 `UnifiedMessageFlowService` 主链路：

- 入站：自动识别语言，自动翻译为中文，消息保留 `originalContent` 与 `displayContentZh`
- 出站：客服中文输入自动翻译为用户语言，消息保留 `originalContent` 与 `displayContentUserLang`
- 会话维度持久化语言策略：`primaryLanguage`、`lastDetectedLanguage`、`translationProvider`、`translationMode`
- 翻译审计持久化：`translation_record` 记录每次翻译用途、状态、审核结果与耗时

队列边界已预留：`FEATURE_TRANSLATION_QUEUE=false` 时走同步 fallback，下一轮可切换 BullMQ/Redis 异步化。

## 容器化部署

### 使用Docker Compose部署完整环境

```bash
# 启动所有服务
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f customer-service

# 停止所有服务
docker-compose down

# 停止并删除所有数据卷
docker-compose down -v
```

### 服务说明

1. **customer-service** - 客服系统主应用（端口：4000）
2. **postgres** - PostgreSQL数据库（端口：5432）
3. **rabbitmq** - RabbitMQ消息队列（端口：5672, 15672）
4. **redis** - Redis缓存（端口：6379）
5. **nginx** - Nginx反向代理（端口：80）
6. **prometheus** - Prometheus监控（端口：9090）
7. **grafana** - Grafana仪表板（端口：3000）
8. **elasticsearch** - Elasticsearch日志存储（端口：9200）
9. **kibana** - Kibana日志界面（端口：5601）
10. **logstash** - Logstash日志处理（端口：5000, 5044）

### 环境变量配置

重要环境变量说明：

```bash
# 数据库配置
DATABASE_TYPE=postgres
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_USERNAME=postgres
POSTGRES_PASSWORD=postgres_password
POSTGRES_DATABASE=customer_service

# JWT配置
JWT_SECRET=your_jwt_secret_key_here
JWT_EXPIRES_IN=7d

# RabbitMQ配置
RABBITMQ_HOST=rabbitmq
RABBITMQ_PORT=5672
RABBITMQ_USERNAME=guest
RABBITMQ_PASSWORD=guest

# Sentry配置
SENTRY_DSN=your_sentry_dsn_here
SENTRY_ENVIRONMENT=production

# 应用配置
NODE_ENV=production
PORT=4000
CORS_ORIGINS=http://localhost:3000,http://localhost:4000
API_PREFIX=api
LOG_LEVEL=info
```

### 数据库初始化

首次启动时，PostgreSQL容器会自动执行 `init-db.sql` 脚本，创建必要的表结构和默认数据。

### 监控和日志

1. **应用监控**：访问 http://localhost:9090 (Prometheus) 查看指标
2. **仪表板**：访问 http://localhost:3000 (Grafana) 查看可视化仪表板
3. **日志查看**：访问 http://localhost:5601 (Kibana) 查看和分析日志
4. **消息队列**：访问 http://localhost:15672 (RabbitMQ管理界面)

### 健康检查

- 应用健康检查：`GET http://localhost:4000/api/health`
- 就绪检查：`GET http://localhost:4000/api/health/readiness`
- 通过Nginx代理：`GET http://localhost/health`

### 构建自定义镜像

```bash
# 构建镜像
docker build -t customer-service:latest .

# 运行单个容器
docker run -d \
  --name customer-service \
  -p 4000:4000 \
  --env-file .env \
  customer-service:latest
```

### Kubernetes部署（可选）

项目已准备好Kubernetes部署配置，包含：
- Deployment配置
- Service配置
- ConfigMap配置
- Secret配置
- Ingress配置
- Horizontal Pod Autoscaler配置

## 注意事项

- 确保 Node.js 版本 >= 18.0.0
- 确保端口 4000 未被占用
- 生产环境中必须设置 `JWT_SECRET`，并通过 `httpOnly Cookie` 传递登录态
- 生产环境默认关闭 TypeORM 自动同步（`NODE_ENV=production`），可通过 `TYPEORM_SYNCHRONIZE=true|false` 显式覆盖
- 翻译服务密钥仅配置在服务端环境变量（`BAIDU_APPID`、`BAIDU_KEY`），前端不应保存密钥
- 翻译指标接口：`GET /translation/metrics`，可通过 `TRANSLATION_METRICS_TOKEN` 启用访问令牌（请求头 `x-metrics-token` 或查询参数 `token`）
- 脱敏公开指标：`GET /translation/metrics/public`，仅返回聚合健康数据，需设置 `TRANSLATION_METRICS_PUBLIC=true` 才可访问
- 用户权限模型：`SUPER_ADMIN`（超级管理员）/ `ADMIN`（管理员）/ `USER`（普通用户）
- 用户名为 `admin` 的账号固定为超级管理员
- 注册接口仅创建普通用户（`USER`）
- 管理员权限仅可由超级管理员授予或撤销（`POST /auth/admin/grant`、`POST /auth/admin/revoke`）
- 用户资料与角色可通过 `GET /auth/me` 查询，超级管理员可通过 `GET /auth/users` 查看用户列表
- 管理员/超级管理员可查看系统日志：页面 `GET /system-logs.html`，接口 `GET /logs/recent?limit=300`
- 日志分两类：`category=USER_USAGE`（普通用户使用日志，含步骤明细）与 `category=OPERATION`（系统/管理操作日志）
- 智能体日志与普通用户使用日志采用同一结构（行为+步骤+详情），同样在 `USER_USAGE` 分类里查看
- 支持自动回复（Webhook 入站消息触发），可通过 `AUTO_REPLY_ENABLED`、`AUTO_REPLY_DELAY_MS`、`AUTO_REPLY_DEFAULT_TEXT` 配置
- 支持智能体自动接入（Webhook 入站触发）：`AUTO_AGENT_ENABLED=true` 时，未被人工领取的会话将由智能体自动回复；支持运行时切换模型，无需改代码。可通过 `AUTO_AGENT_PROVIDER` 选择 `openai_compatible` 或 `webhook`
- 当 `AUTO_AGENT_PROVIDER=openai_compatible`：使用 `AUTO_AGENT_MODEL`、`AUTO_AGENT_BASE_URL`、`AUTO_AGENT_API_KEY`、`AUTO_AGENT_TEMPERATURE`、`AUTO_AGENT_MAX_TOKENS`、`AUTO_AGENT_SYSTEM_PROMPT`
- 当 `AUTO_AGENT_PROVIDER=webhook`：使用 `AUTO_AGENT_WEBHOOK_URL`（返回字段兼容 `reply/replyText/text/message`）
- 智能体默认会"按用户来信语言回复"（例如英文来信默认英文回，不强制中文）
- 可通过 `AUTO_AGENT_FORCE_REPLY_LANGUAGE=true` 强制同语种发送（即使模型/回调返回中文，也会在发送前翻译为用户来信语言）
- 智能体调用失败时将回退到同语种默认文案；若设置 `AUTO_AGENT_FALLBACK_TEXT` 则使用该文案覆盖默认回退，超时统一受 `AUTO_AGENT_TIMEOUT_MS` 控制
- 渠道设置接口（需登录）：`GET /channel`、`POST /channel`、`PUT /channel/:id/toggle`、`DELETE /channel/:id`
- 初始化管理员账号时请先设置 `ADMIN_PASSWORD` 环境变量
- 多语言翻译支持东南亚语言优先（泰语、越南语、印尼语、马来语、菲律宾语、缅甸语、高棉语、老挝语），会话中用户消息会自动显示中文翻译
- 客服输入中文发送时会自动翻译为该会话识别到的用户语言（调用 `/translation/translate`）

## 切环境命令清单（PowerShell）

用于 `test-*.js` 脚本的可配置地址：

- `API_BASE`：默认 `http://localhost:4000`
- `SERVER_BASE`：默认 `http://localhost:3002`
- `AUTH_BASE`：默认 `http://localhost:3008`（未设置时会回退到 `API_BASE`）

### 本地环境

```powershell
$env:API_BASE='http://localhost:4000'
$env:SERVER_BASE='http://localhost:3002'
$env:AUTH_BASE='http://localhost:3008'
$env:SUPER_ADMIN_PASSWORD='你的admin密码'
node test-system.js
npm run test:role
```

### 测试环境

```powershell
$env:API_BASE='http://10.0.0.15:4000'
$env:SERVER_BASE='http://10.0.0.15:3002'
$env:AUTH_BASE='http://10.0.0.15:4000'
node test-api.js
node test-auth.js
```

### 生产环境

```powershell
$env:API_BASE='https://api.your-domain.com'
$env:SERVER_BASE='https://api.your-domain.com'
$env:AUTH_BASE='https://api.your-domain.com'
node test-translation-api.js
```

### 清除临时变量

```powershell
Remove-Item Env:API_BASE -ErrorAction SilentlyContinue
Remove-Item Env:SERVER_BASE -ErrorAction SilentlyContinue
Remove-Item Env:AUTH_BASE -ErrorAction SilentlyContinue
```

## 切环境命令清单（CMD）

### 本地环境

```bat
set API_BASE=http://localhost:4000
set SERVER_BASE=http://localhost:3002
set AUTH_BASE=http://localhost:3008
node test-system.js
```

### 测试环境

```bat
set API_BASE=http://10.0.0.15:4000
set SERVER_BASE=http://10.0.0.15:3002
set AUTH_BASE=http://10.0.0.15:4000
node test-api.js
node test-auth.js
```

### 生产环境

```bat
set API_BASE=https://api.your-domain.com
set SERVER_BASE=https://api.your-domain.com
set AUTH_BASE=https://api.your-domain.com
node test-translation-api.js
```

### 清除临时变量

```bat
set API_BASE=
set SERVER_BASE=
set AUTH_BASE=
```

## 优化和新增功能

### 已完成的高优先级优化

1. **WebSocket实时通信集成** - 使用Socket.IO实现实时消息推送
2. **管理面板仪表板** - 提供系统概览和实时数据监控
3. **API文档完善** - 集成Swagger/OpenAPI文档
4. **测试覆盖率提升** - 单元测试和集成测试覆盖
5. **微服务架构改造** - 设计微服务拆分方案
6. **消息队列集成** - 使用RabbitMQ处理异步任务
7. **容器化部署** - Docker和Docker Compose配置

### 技术特性

- **类型安全**：TypeScript严格模式，减少运行时错误
- **模块化设计**：符合NestJS最佳实践的模块化架构
- **安全性**：JWT认证、速率限制、输入验证
- **可观测性**：结构化日志、指标收集、分布式追踪
- **可扩展性**：支持水平扩展、消息队列、缓存层
- **监控告警**：集成Prometheus、Grafana、Sentry
- **容器化**：完整的Docker生态支持

### 后续计划

- 智能客服功能（AI对话）
- 多租户支持
- 移动端应用
- 语音客服集成
- 视频客服支持
- 更丰富的报表和分析功能
