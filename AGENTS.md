# AGENT 功能文档

## 概述

AGENT功能是客服系统的核心模块，负责管理客服人员（Agent）的状态、技能、任务分配和绩效统计。本模块提供了完整的客服管理系统，支持人工客服和AI客服的混合模式。

## 功能特性

### 1. 客服管理
- **客服创建与维护**：支持创建、查询、更新和删除客服账号
- **多角色支持**：客服（AGENT）、主管（SUPERVISOR）、管理员（ADMIN）、系统（SYSTEM）
- **多类型支持**：人工客服（HUMAN）、AI客服（AI）、混合客服（HYBRID）
- **状态管理**：在线（ONLINE）、离线（OFFLINE）、忙碌（BUSY）、离开（AWAY）、培训中（TRAINING）

### 2. 技能管理
- **技能标签**：为客服添加技能标签（如：客户服务、技术支持、账单处理等）
- **技能等级**：初级（BEGINNER）、中级（INTERMEDIATE）、高级（ADVANCED）、专家（EXPERT）
- **技能分类**：支持按类别组织技能

### 3. 任务分配
- **智能分配**：根据客服技能、当前负载和优先级智能分配任务
- **任务类型**：对话（CONVERSATION）、任务（TASK）、工单（TICKET）、事件（INCIDENT）
- **状态跟踪**：待处理（PENDING）、已接受（ACCEPTED）、进行中（IN_PROGRESS）、已完成（COMPLETED）等

### 4. 绩效统计
- **多维度统计**：按小时、日、周、月、年统计绩效
- **关键指标**：对话总数、完成率、平均响应时间、客户满意度等
- **技能使用统计**：记录各技能的使用频率和效果

### 5. AI聊天集成
- **多提供商支持**：OpenAI兼容API、Webhook回复
- **多语言支持**：自动检测输入语言，支持中英文等10+种语言
- **智能回复**：根据对话上下文生成合适的回复
- **回退机制**：当AI服务不可用时提供预设回复

## 数据库实体

### Agent（客服）
```typescript
@Entity('agent')
export class Agent {
  id: string;                    // UUID主键
  username: string;              // 用户名（唯一）
  email: string;                 // 邮箱（唯一）
  displayName: string;           // 显示名称
  status: AgentStatus;           // 状态
  role: AgentRole;               // 角色
  type: AgentType;               // 类型
  maxConcurrentConversations: number;  // 最大并发对话数
  currentConversations: number;  // 当前对话数
  isActive: boolean;             // 是否激活
  metadata: Record<string, any>; // 元数据
  lastSeenAt: Date;              // 最后在线时间
  lastActiveAt: Date;            // 最后活动时间
  skills: AgentSkill[];          // 技能列表
  assignments: AgentAssignment[]; // 任务分配记录
  performances: AgentPerformance[]; // 绩效记录
}
```

### AgentSkill（客服技能）
```typescript
@Entity('agent_skill')
export class AgentSkill {
  id: string;                    // UUID主键
  name: string;                  // 技能名称（唯一）
  description: string;           // 技能描述
  category: string;              // 技能分类
  level: SkillLevel;             // 技能等级
  priority: number;              // 优先级
  isActive: boolean;             // 是否激活
  metadata: Record<string, any>; // 元数据
  agents: Agent[];               // 拥有此技能的客服
}
```

### AgentAssignment（任务分配）
```typescript
@Entity('agent_assignment')
export class AgentAssignment {
  id: string;                    // UUID主键
  agentId: string;               // 客服ID
  conversationId: string;        // 对话ID
  status: AssignmentStatus;      // 任务状态
  type: AssignmentType;          // 任务类型
  title: string;                 // 任务标题
  description: string;           // 任务描述
  priority: number;              // 优先级
  timeoutSeconds: number;        // 超时时间（秒）
  assignedAt: Date;              // 分配时间
  acceptedAt: Date;              // 接受时间
  startedAt: Date;               // 开始时间
  completedAt: Date;             // 完成时间
  metadata: Record<string, any>; // 元数据
  agent: Agent;                  // 关联的客服
}
```

### AgentPerformance（客服绩效）
```typescript
@Entity('agent_performance')
export class AgentPerformance {
  id: string;                    // UUID主键
  agentId: string;               // 客服ID
  period: PerformancePeriod;     // 统计周期
  periodStart: Date;             // 周期开始时间
  periodEnd: Date;               // 周期结束时间
  
  // 对话统计
  totalConversations: number;    // 总对话数
  completedConversations: number; // 完成对话数
  rejectedConversations: number; // 拒绝对话数
  timeoutConversations: number;  // 超时对话数
  transferredConversations: number; // 转接对话数
  
  // 时间统计
  totalResponseTimeMs: number;   // 总响应时间（毫秒）
  avgResponseTimeMs: number;     // 平均响应时间（毫秒）
  totalResolutionTimeMs: number; // 总解决时间（毫秒）
  avgResolutionTimeMs: number;   // 平均解决时间（毫秒）
  
  // 质量指标
  satisfactionScore: number;     // 满意度评分
  satisfactionCount: number;     // 满意度评价次数
  resolutionRate: number;        // 解决率
  firstContactResolutionRate: number; // 首次接触解决率
  
  // 消息统计
  totalMessagesSent: number;     // 发送消息总数
  totalMessagesReceived: number; // 接收消息总数
  avgMessagesPerConversation: number; // 平均每对话消息数
  
  // 技能使用统计
  skillUsage: Record<string, number>; // 技能使用统计
  channelStats: Record<string, any>;  // 渠道统计
  metadata: Record<string, any>;      // 元数据
  
  agent: Agent;                  // 关联的客服
}
```

## API接口

### 客服管理
- `POST /agent` - 创建客服
- `GET /agent` - 获取客服列表（支持筛选）
- `GET /agent/:id` - 获取客服详情
- `PUT /agent/:id` - 更新客服信息
- `DELETE /agent/:id` - 删除客服

### 状态管理
- `POST /agent/:id/status` - 设置客服状态
- `GET /agent/available/list` - 获取可用客服列表
- `GET /agent/online/list` - 获取在线客服列表
- `GET /agent/:id/online` - 检查客服是否在线
- `POST /agent/:id/online/heartbeat` - 记录客服心跳

### 技能管理
- `POST /agent/:id/skills` - 为客服添加技能
- `PUT /agent/skills/:skillId` - 更新技能信息
- `DELETE /agent/skills/:skillId` - 删除技能

### 任务分配
- `POST /agent/assign` - 分配任务给客服
- `PUT /agent/assignments/:assignmentId/status` - 更新任务状态
- `GET /agent/:id/assignments` - 获取客服的任务列表
- `POST /agent/find-best` - 智能查找最适合的客服

### 绩效管理
- `POST /agent/:id/performance` - 更新客服绩效
- `GET /agent/:id/performance` - 获取客服绩效记录

### AI聊天
- `POST /agent/generate-reply` - 生成AI回复

### 原有功能（兼容）
- `POST /agent/claim` - 认领对话
- `POST /agent/release` - 释放对话
- `POST /agent/heartbeat` - 对话心跳

## 配置说明

### 环境变量
```bash
# Agent功能开关
AUTO_AGENT_ENABLED=true

# AI回复提供商 (openai_compatible 或 webhook)
AUTO_AGENT_PROVIDER=openai_compatible

# OpenAI配置
AUTO_AGENT_MODEL=gpt-3.5-turbo
AUTO_AGENT_BASE_URL=https://api.openai.com/v1
AUTO_AGENT_API_KEY=your-api-key
AUTO_AGENT_TEMPERATURE=0.3
AUTO_AGENT_MAX_TOKENS=512
AUTO_AGENT_SYSTEM_PROMPT=你是电商客服智能体。请简洁、礼貌、可执行地回复用户。

# Webhook配置
AUTO_AGENT_WEBHOOK_URL=https://your-webhook-endpoint.com
AUTO_AGENT_TIMEOUT_MS=8000

# 语言配置
AUTO_AGENT_FORCE_REPLY_LANGUAGE=true
AUTO_AGENT_FALLBACK_TEXT=您好，已收到您的消息。我会尽快为您处理。
```

## 使用示例

### 创建客服
```bash
curl -X POST http://localhost:3000/agent \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{
    "username": "agent001",
    "email": "agent001@example.com",
    "displayName": "客服001",
    "role": "agent",
    "type": "human",
    "maxConcurrentConversations": 5,
    "skills": ["customer_service", "technical_support"]
  }'
```

### 分配任务
```bash
curl -X POST http://localhost:3000/agent/assign \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{
    "agentId": "agent-123",
    "conversationId": "conv-456",
    "type": "conversation",
    "priority": 1,
    "metadata": {
      "customerTier": "premium",
      "issueType": "technical"
    }
  }'
```

### 生成AI回复
```bash
curl -X POST http://localhost:3000/agent/generate-reply \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{
    "conversationId": "conv-123",
    "storeId": "store-456",
    "channel": "web",
    "text": "我的订单什么时候发货？"
  }'
```

## 测试

### 单元测试
运行Agent服务单元测试：
```bash
cd core
npm test -- agent.service.spec.ts
```

### API测试
使用Postman或curl测试API接口，确保所有端点正常工作。

## 部署说明

1. **数据库迁移**：确保数据库表已创建
2. **环境配置**：设置必要的环境变量
3. **服务启动**：启动NestJS应用
4. **监控配置**：配置性能监控和日志记录

## 注意事项

1. **并发控制**：确保客服不会超过最大并发对话数
2. **状态同步**：定期同步在线状态，清理超时客服
3. **性能优化**：对于大量客服，考虑分页查询和缓存
4. **安全考虑**：确保API访问权限控制，防止未授权访问

## 版本历史

### v1.0.0 (2026-03-09)
- 初始版本：基础客服管理功能
- 新增：技能管理、任务分配、绩效统计
- 集成：AI聊天功能
- 完善：API文档和测试用例