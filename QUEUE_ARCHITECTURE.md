# Redis + BullMQ 异步队列架构集成指南

## 概述

本文档描述了如何为"统一消息会话中台 + 翻译中台"集成 Redis + BullMQ 异步队列基础设施，支持翻译和消息发送链路的异步处理。

## 核心特性

- **异步任务队列**：基于 BullMQ，支持翻译和消息发送异步处理
- **特性开关控制**：通过环境变量 `FEATURE_TRANSLATION_QUEUE` 和 `FEATURE_SEND_QUEUE` 控制异步/同步模式
- **自动重试**：支持指数退避重试策略，翻译队列 3 次，发送队列 5 次
- **并发控制**：翻译队列并发 5，发送队列并发 10
- **优雅降级**：异步失败时自动 fallback 至同步执行
- **状态管理**：完整的消息状态追踪（QUEUED_FOR_TRANSLATION → TRANSLATING → TRANSLATED → QUEUED_TO_SEND → SENDING → SENT）

## 环境配置

### 必需环境变量

```bash
# 队列功能开关
FEATURE_MQ=true
FEATURE_TRANSLATION_QUEUE=true          # 翻译队列异步开关（false 时回退同步）
FEATURE_SEND_QUEUE=true                 # 发送队列异步开关（false 时回退同步）

# Redis 连接配置
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=                         # 可选，如无则留空
REDIS_DB=0
REDIS_TLS=false                        # 是否启用 TLS（生产环境建议 true）
```

### 可选环境变量

```bash
FEATURE_MQ=false                       # 完全禁用队列基础设施
```

## 架构组件

### 1. 队列基础设施 (`src/infra/mq/`)

#### `queue.constants.ts` - 队列常量定义
定义所有队列名称、任务类型、重试配置、并发数：
- `TRANSLATION_QUEUE`: 翻译任务队列
- `MESSAGE_SEND_QUEUE`: 消息发送队列
- `TRANSLATION_JOB_TYPES.TRANSLATE_INBOUND` / `TRANSLATE_OUTBOUND`
- `MESSAGE_SEND_JOB_TYPES.SEND_OUTBOUND`

#### `queue.config.ts` - Redis 连接配置
- `QueueConfigService`：负责 Redis 连接配置和特性开关检查
- 方法：`getRedisConnection()`, `isTranslationQueueEnabled()`, `isMessageSendQueueEnabled()`

#### `queue.service.ts` - 队列管理服务
- `QueueService`：BullMQ 队列管理中心
- 方法：
  - `createQueue()`: 创建队列实例
  - `getQueue()`: 获取队列引用
  - `addJob()`: 向队列添加任务
  - `registerWorker()`: 注册 worker 处理器
  - `getQueueStats()`: 获取队列统计信息
  - `closeAll()`: 优雅关闭所有队列和 worker

#### `queue.module.ts` - NestJS 模块
导出 `QueueConfigService` 和 `QueueService` 供其他模块使用。

### 2. 翻译 Worker (`src/modules/translation/workers/`)

#### `translation.worker.ts` - 翻译任务处理器
- `TranslationWorker`：实现 `OnModuleInit` 接口，应用启动时自动初始化
- 消费 TRANSLATION_QUEUE，调用 `TranslationOrchestratorService` 执行实际翻译
- 支持两种任务类型：
  - `TRANSLATE_INBOUND`: 翻译客户消息（中文）
  - `TRANSLATE_OUTBOUND`: 翻译系统回复（目标语言）
- 失败时触发 BullMQ 自动重试机制

### 3. 消息发送 Worker (`src/modules/webhook/workers/`)

#### `message-send.worker.ts` - 消息发送任务处理器
- `MessageSendWorker`：实现 `OnModuleInit` 接口，应用启动时自动初始化
- 消费 MESSAGE_SEND_QUEUE，调用渠道适配器执行实际发送
- 支持任务类型：
  - `SEND_OUTBOUND`: 发送出站消息到各渠道（TikTok、Shopify 等）
- 更新消息 status 并处理失败重试

### 4. 消息流处理 (`src/modules/chat-domain/services/`)

#### `unified-message-flow.service.ts` - 改造
- `queueTranslationJob()`: 改造支持异步队列
  - 检查 `FEATURE_TRANSLATION_QUEUE` feature flag
  - 启用时：将任务添加到队列，返回占位符结果，由 worker 异步处理
  - 禁用时：回退至 `executeTranslationSync()` 同步执行
  
- `queueSendJob()`: 改造支持异步队列
  - 检查 `FEATURE_SEND_QUEUE` feature flag
  - 启用时：将任务添加到队列，立即返回 `{ ok: true }`
  - 禁用时：回退至 `executeSendSync()` 同步执行

- 新增方法：
  - `executeTranslationSync()`: 同步翻译执行逻辑（fallback）
  - `executeSendSync()`: 同步发送执行逻辑（fallback）

## 流程图

### 入站消息翻译流程

```
客户消息入站
    ↓
handleInboundMessage()
    ↓
queueTranslationJob({ purpose: 'inbound' })
    ↓
[Feature: FEATURE_TRANSLATION_QUEUE]
    ├─ enabled  → addJob() to TRANSLATION_QUEUE → 返回占位符 → Worker 异步翻译
    └─ disabled → 直接调用 processInboundTranslation() 同步翻译
    ↓
消息状态更新：DISPLAY_READY
    ↓
WebSocket 推送给前端
```

### 出站消息流程（翻译 + 发送）

```
代理回复消息
    ↓
handleAgentReply()
    ↓
queueTranslationJob({ purpose: 'outbound' })
    ├─ 翻译队列处理...
    └─ 返回翻译结果
    ↓
构建 UnifiedOutboundMessage
    ↓
queueSendJob(outbound, messageId)
    ↓
[Feature: FEATURE_SEND_QUEUE]
    ├─ enabled  → addJob() to MESSAGE_SEND_QUEUE → Worker 异步发送
    └─ disabled → 直接调用适配器同步发送
    ↓
消息状态更新：SENT/FAILED
```

## Worker 自动初始化

Workers 通过 NestJS `OnModuleInit` 生命周期钩子自动初始化：

1. **TranslationWorker**: 在 TranslationModule init 时自动初始化（如果 FEATURE_TRANSLATION_QUEUE 启用）
2. **MessageSendWorker**: 在 WebhookModule init 时自动初始化（如果 FEATURE_SEND_QUEUE 启用）

若初始化失败，会记录错误日志但不阻止应用启动，应用仍可使用 fallback 同步模式继续运行。

## 消息状态状态机

```
RECEIVED
    ↓
STORED
    ↓
QUEUED_FOR_TRANSLATION  (异步队列入队)
    ↓
TRANSLATING             (Worker 处理中)
    ↓
TRANSLATED              (翻译完成)
    ↓
QUEUED_TO_SEND          (异步队列入队)
    ↓
SENDING                 (Worker 处理中)
    ↓
SENT / FAILED
```

## 配置示例

### Docker Compose (Redis)

```yaml
redis:
  image: redis:7-alpine
  ports:
    - "6379:6379"
  environment:
    - REDIS_PASSWORD=your_password
  volumes:
    - redis-data:/data
```

### 应用启动脚本

```bash
#!/bin/bash
# .env
FEATURE_MQ=true
FEATURE_TRANSLATION_QUEUE=true
FEATURE_SEND_QUEUE=true
REDIS_HOST=${REDIS_HOST:-localhost}
REDIS_PORT=${REDIS_PORT:-6379}
REDIS_PASSWORD=${REDIS_PASSWORD:-}
REDIS_DB=${REDIS_DB:-0}
REDIS_TLS=${REDIS_TLS:-false}

npm run start:prod
```

### 灰度发布策略

```bash
# Step 1: 仅启用翻译队列测试
FEATURE_TRANSLATION_QUEUE=true
FEATURE_SEND_QUEUE=false

# Step 2: 观察 1-2 周，确认无问题后启用发送队列
FEATURE_TRANSLATION_QUEUE=true
FEATURE_SEND_QUEUE=true

# Step 3: 可选 - 禁用同步 fallback（单队列模式）
FEATURE_TRANSLATION_QUEUE=true
FEATURE_SEND_QUEUE=true
# (移除 fallback 代码后)
```

## 监控 & 调试

### 查看队列统计

```typescript
// 在控制器或服务中
const stats = await this.queueService.getQueueStats('translation_queue');
console.log(stats);
// 输出: { waiting: 10, active: 2, completed: 1000, failed: 5, delayed: 0 }
```

### 查看 Redis 键值

```bash
# 使用 Redis CLI
redis-cli
> KEYS bull:translation_queue:*
> HGETALL bull:translation_queue:active
```

### 日志查看

```
[TranslationWorker] Translation worker initialized with concurrency 5
[TranslationWorker] Processing translation job 12345 (type: translate_inbound)
[TranslationWorker] Inbound translation completed for message msg_001
```

### 失败任务恢复

```bash
# BullMQ 会自动重试，但如需手动处理：
# 通过 BullMQ Admin 面板或 CLI 重处理失败的任务
npm install -g @bull-board/cli
bull-cli TRANSLATION_QUEUE restart-failed
```

## 性能优化建议

1. **调整并发数**: 根据服务器 CPU 与翻译/发送服务响应时间
   - 翻译: 当前 5，可调 3-10
   - 发送: 当前 10，可调 5-20

2. **调整重试策略**: 
   - 翻译服务不稳定：增加 maxAttempts
   - 网络波动严重：增加 backoff delay

3. **监控队列深度**:
   ```typescript
   // 定时检查队列深度
   setInterval(async () => {
     const stats = await this.queueService.getQueueStats('translation_queue');
     if (stats.waiting > 1000) {
       this.logger.warn('Translation queue depth exceeded 1000');
     }
   }, 60000);
   ```

4. **Redis 持久化**:
   - 配置 AOF 或 RDB 以防止队列任务丢失

## 故障排查

### 问题：Worker 未初始化
**症状**: 任务添加到队列但无人处理
**解决**:
1. 检查 feature flag 是否启用
2. 查看应用启动日志中的 "worker initialized" 消息
3. 确保 Redis 连接正常

### 问题：任务重试循环
**症状**: 同一任务不断重试但总是失败
**解决**:
1. 查看 worker 错误日志找出根本原因
2. 修复底层服务（翻译API、渠道适配器）
3. 如需暂停，可禁用 feature flag 或手动删除 Redis 队列键

### 问题：消息状态不更新
**症状**: 消息卡在 TRANSLATING 或 SENDING 状态
**解决**:
1. 检查 Worker 是否正常处理
2. 查看数据库连接是否正常（worker 需更新 message status）
3. 检查相关 service 依赖注入是否完成

## 维护清单

- [ ] 周检查 Redis 内存使用（健康的应该不超过总内存的 10%）
- [ ] 月检查失败队列深度并处理异常任务
- [ ] 监控队列处理延迟（P99 应 < 5s）
- [ ] 定期备份 Redis 持久化文件
- [ ] 更新 BullMQ 依赖版本（重大安全补丁）

## 相关文件变更清单

### 新增文件
- ✅ `src/infra/mq/queue.constants.ts` - 队列常量
- ✅ `src/infra/mq/queue.config.ts` - Redis 配置服务
- ✅ `src/infra/mq/queue.service.ts` - 队列管理服务
- ✅ `src/infra/mq/queue.module.ts` - NestJS 模块
- ✅ `src/infra/mq/queue-worker.initializer.ts` - Worker 初始化器（备用）
- ✅ `src/modules/translation/workers/translation.worker.ts` - 翻译 Worker
- ✅ `src/modules/webhook/workers/message-send.worker.ts` - 发送 Worker

### 修改文件
- ✅ `src/config/configuration.ts` - 新增 Redis 和队列 feature flag 配置
- ✅ `src/app.module.ts` - 导入 QueueModule
- ✅ `src/modules/translation/translation.module.ts` - 注册 TranslationWorker
- ✅ `src/modules/webhook/webhook.module.ts` - 注册 MessageSendWorker
- ✅ `src/modules/chat-domain/services/unified-message-flow.service.ts` - 改造 queueTranslationJob 和 queueSendJob，新增 executeTranslationSync 和 executeSendSync
- ✅ `package.json` - 添加 bullmq@^5.14.10 和 redis@^4.7.0 依赖

## 依赖声明

- NestJS: ^11.1.16
- BullMQ: ^5.14.10 (新增)
- Redis: ^4.7.0 (新增)
- TypeORM: ^0.3.28 (已有)

## 验证步骤

1. **编译验证**: `npm run build` ✅ (已验证)
2. **运行测试**: `npm run test:ai-pipeline` (待验证)
3. **本地运行**: `npm run start:dev` (待验证)
4. **功能测试**:
   - 发送入站消息，验证翻译队列被消费
   - 发送代理回复，验证发送队列被消费
   - 禁用 feature flag，验证 fallback 同步模式
   - 检查消息 status 正确更新

## 后续优化方向

1. **BullMQ Admin UI**: 集成官方管理面板用于可视化监控
2. **Metrics 导出**: 添加 Prometheus metrics 用于 Grafana 监控
3. **死信队列**: 为持续失败的任务建立 DLQ
4. **优先级队列**: 支持高优先级消息优先处理
5. **分布式 Tracing**: 集成链路追踪（Jaeger/Zipkin）
