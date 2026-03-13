# Order System v1.5

## 概述

本次 v1.5 为客服场景新增只读订单查询能力，目标是支持以下典型问题：

- 订单是否存在
- 当前订单状态是什么
- 是否已经发货
- 物流单号是什么
- 是否存在退款记录

实现策略：

- 保留原有 legacy `Order` 实体与 CRUD 逻辑，不破坏既有模块
- 新增独立的 v1.5 数据模型，避免和旧表冲突
- 使用 feature flag 控制模块启用
- 提供面向客服/AI 查询的只读接口

## Feature Flag

在 `.env` 中启用：

```env
FEATURE_ORDER=true
```

代码路径：

- `src/config/features.config.ts`
- `src/app.features.ts`
- `src/modules/order/order.module.ts`

## 新增数据表

### orders_v15

主订单表。

核心字段：

- `id`
- `orderNumber`
- `channel`
- `channelOrderId`
- `customerName`
- `customerEmail`
- `customerPhone`
- `status`
- `currency`
- `totalAmount`
- `createdAt`
- `updatedAt`

### order_items

订单商品明细。

核心字段：

- `id`
- `orderId`
- `productId`
- `productName`
- `sku`
- `quantity`
- `price`
- `createdAt`

### shipments

订单物流记录。

核心字段：

- `id`
- `orderId`
- `carrier`
- `trackingNumber`
- `status`
- `shippedAt`
- `deliveredAt`
- `createdAt`

### refunds

订单退款记录。

核心字段：

- `id`
- `orderId`
- `amount`
- `reason`
- `status`
- `createdAt`

## 实体关系

- `OrderEntity` -> `OrderItemEntity[]`
- `OrderEntity` -> `ShipmentEntity[]`
- `OrderEntity` -> `RefundEntity[]`

所有子表均通过 `orderId` 关联到 `orders_v15.id`，并设置 `ON DELETE CASCADE`。

## 新增接口

### 1. 搜索订单

`GET /api/v1/orders/search`

支持参数：

- `query`
- `orderNumber`
- `customerEmail`
- `customerPhone`
- `limit`
- `page`

示例：

```http
GET /api/v1/orders/search?query=TK10001
GET /api/v1/orders/search?customerEmail=john@example.com
```

### 2. 查询订单详情

`GET /api/v1/orders/:id`

返回：

- `order`
- `items`
- `shipments`
- `refunds`

### 3. 查询最新物流

`GET /api/v1/orders/:id/shipment`

返回当前订单最新一条物流记录。

## Demo 数据

migration 会插入一条演示订单数据：

- `orderNumber`: `TK10001`
- `channel`: `tiktok`
- `customerName`: `John Smith`
- `customerEmail`: `john@example.com`
- `status`: `shipped`
- `totalAmount`: `49.99`

关联数据：

- 商品：`Lunar Jade Bracelet`
- SKU：`LJB-001`
- 物流公司：`DHL`
- 单号：`DHL12345678`
- 物流状态：`in_transit`
- 退款状态：`pending`

## 关键文件

- `src/modules/order/entities/order.entity.ts`
- `src/modules/order/entities/order-item.entity.ts`
- `src/modules/order/entities/shipment.entity.ts`
- `src/modules/order/entities/refund.entity.ts`
- `src/modules/order/dto/order-search.dto.ts`
- `src/modules/order/dto/order-response.dto.ts`
- `src/modules/order/order-query.service.ts`
- `src/modules/order/order-query.controller.ts`
- `src/modules/order/order.module.ts`
- `src/migrations/1715000000000-OrderSystemV15.ts`

## 验证建议

执行顺序：

1. `npm install --legacy-peer-deps`
2. `npm run migration:run`
3. `npm run build`
4. `npm run start:dev`

建议验证：

```http
GET /api/v1/orders/search?query=TK10001
GET /api/v1/orders/search?customerEmail=john@example.com
GET /api/v1/orders/<demo-order-id>
GET /api/v1/orders/<demo-order-id>/shipment
```

## 自动回归脚本（verify-order-api.ps1）

为减少手工重复命令，已新增一键验证脚本：

- `scripts/verify-order-api.ps1`

默认会按顺序验证：

1. `GET /api/v1/orders/search?query=TK10001`
2. `GET /api/v1/orders/:id`
3. `GET /api/v1/orders/:id/shipment`

### 参数

- `-BaseUrl`：默认 `http://localhost:4000`
- `-JwtToken`：JWT token（可直接传入）
- `-Query`：默认 `TK10001`
- `-Username`：可选，未传 token 时可配合登录
- `-Password`：可选，未传 token 时可配合登录

### 使用方式

方式 1：直接传入 token

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify-order-api.ps1 -BaseUrl "http://localhost:4000" -JwtToken "<your_jwt_token>" -Query "TK10001"
```

方式 2：使用环境变量 token（推荐）

```powershell
$env:ORDER_API_JWT_TOKEN="<your_jwt_token>"
npm run verify:order
```

方式 3：不传 token，使用账号密码自动登录后再验证

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\verify-order-api.ps1 -Username "admin" -Password "admin123"
```

### 输出内容

脚本会输出每一步的状态码与关键字段：

- `search`：是否成功、`orderNumber`、`id`
- `detail`：是否成功、`customerName`、`customerEmail`、`status`
- `shipment`：是否成功、`carrier`、`trackingNumber`、`status`
- 最终汇总：`[summary] PASS` / `[summary] FAIL`

### 容错行为

以下情况会明确报错并以非 0 退出：

- token 缺失
- `search` 返回空
- 详情接口失败
- 物流接口失败
- JSON 解析失败

## 兼容性说明

- legacy `src/modules/order/order.entity.ts` 保持不变
- legacy `OrderService` / `OrderController` 保持不变
- v1.5 查询能力以新增实体和新增只读 controller/service 方式接入
- 当前实现未改动用户记忆中禁止直接修改的核心 AI 链路文件
