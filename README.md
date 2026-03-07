# 客服系统

## 项目介绍

这是一个客服系统，支持实时通信功能，使用 Express + Socket.IO 构建。

## 技术栈

- Node.js 18+
- Express
- Socket.IO
- NestJS
- TypeScript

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

### 仅启动 Express + Socket.IO（兼容旧入口）

```bash
npm run start:express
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

- Express + Socket.IO 服务器：http://localhost:3001
- NestJS 服务器：http://localhost:4000

## 目录结构

- `public/` - 静态文件目录
- `src/` - NestJS 源代码目录
- `server.js` - Express + Socket.IO 服务器
- `package.json` - 项目配置和依赖
- `.env.example` - 环境变量示例

## 功能说明

- 支持 WebSocket 实时通信
- 静态文件服务
- 基本的消息广播功能
- 登录系统
- 消息管理
- 对话管理
- 渠道绑定管理（渠道设置）

## 注意事项

- 确保 Node.js 版本 >= 18.0.0
- 确保端口 4000 和 3001 未被占用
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
- 智能体默认会“按用户来信语言回复”（例如英文来信默认英文回，不强制中文）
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
