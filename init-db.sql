-- 客服系统数据库初始化脚本
-- 创建扩展（如果需要）
-- CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 创建用户表
CREATE TABLE IF NOT EXISTS "user" (
    id SERIAL PRIMARY KEY,
    username VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    role VARCHAR(50) DEFAULT 'customer',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP,
    is_active BOOLEAN DEFAULT true
);

-- 创建对话表
CREATE TABLE IF NOT EXISTS conversation (
    id VARCHAR(255) PRIMARY KEY,
    customer_id VARCHAR(255),
    customer_name VARCHAR(255),
    channel VARCHAR(50),
    channel_id VARCHAR(255),
    status VARCHAR(50) DEFAULT 'open',
    claimed_by INTEGER REFERENCES "user"(id),
    claimed_at TIMESTAMP,
    last_message_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    closed_at TIMESTAMP,
    close_reason VARCHAR(255),
    metadata JSONB
);

-- 创建消息表
CREATE TABLE IF NOT EXISTS message (
    id VARCHAR(255) PRIMARY KEY,
    conversation_id VARCHAR(255) NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
    sender_id VARCHAR(255),
    sender_name VARCHAR(255),
    content TEXT,
    type VARCHAR(50) DEFAULT 'text',
    status VARCHAR(50) DEFAULT 'sent',
    direction VARCHAR(50),
    channel VARCHAR(50),
    channel_message_id VARCHAR(255),
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    delivered_at TIMESTAMP,
    read_at TIMESTAMP,
    metadata JSONB,
    error TEXT
);

-- 创建渠道表
CREATE TABLE IF NOT EXISTS channel (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,
    config JSONB NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 创建自动回复表
CREATE TABLE IF NOT EXISTS auto_reply (
    id SERIAL PRIMARY KEY,
    trigger_type VARCHAR(50) NOT NULL,
    trigger_value TEXT,
    reply_content TEXT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    priority INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 创建日志表
CREATE TABLE IF NOT EXISTS log (
    id SERIAL PRIMARY KEY,
    level VARCHAR(50) NOT NULL,
    message TEXT NOT NULL,
    context JSONB,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    source VARCHAR(255)
);

-- 创建分析表
CREATE TABLE IF NOT EXISTS analytics (
    id SERIAL PRIMARY KEY,
    metric_name VARCHAR(255) NOT NULL,
    metric_value DOUBLE PRECISION NOT NULL,
    dimension JSONB,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 创建订单表
CREATE TABLE IF NOT EXISTS "order" (
    id VARCHAR(255) PRIMARY KEY,
    customer_id VARCHAR(255),
    customer_name VARCHAR(255),
    channel VARCHAR(50),
    channel_order_id VARCHAR(255),
    status VARCHAR(50),
    total_amount DECIMAL(10, 2),
    currency VARCHAR(10),
    items JSONB,
    shipping_address JSONB,
    billing_address JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB
);

-- 创建优惠券表
CREATE TABLE IF NOT EXISTS coupon (
    id SERIAL PRIMARY KEY,
    code VARCHAR(255) NOT NULL UNIQUE,
    discount_type VARCHAR(50) NOT NULL,
    discount_value DECIMAL(10, 2),
    min_order_amount DECIMAL(10, 2),
    valid_from TIMESTAMP,
    valid_to TIMESTAMP,
    usage_limit INTEGER,
    used_count INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 创建索引以提高查询性能
CREATE INDEX IF NOT EXISTS idx_conversation_status ON conversation(status);
CREATE INDEX IF NOT EXISTS idx_conversation_customer_id ON conversation(customer_id);
CREATE INDEX IF NOT EXISTS idx_conversation_channel ON conversation(channel);
CREATE INDEX IF NOT EXISTS idx_conversation_claimed_by ON conversation(claimed_by);
CREATE INDEX IF NOT EXISTS idx_conversation_last_message_at ON conversation(last_message_at);

CREATE INDEX IF NOT EXISTS idx_message_conversation_id ON message(conversation_id);
CREATE INDEX IF NOT EXISTS idx_message_sent_at ON message(sent_at);
CREATE INDEX IF NOT EXISTS idx_message_status ON message(status);
CREATE INDEX IF NOT EXISTS idx_message_direction ON message(direction);

CREATE INDEX IF NOT EXISTS idx_log_timestamp ON log(timestamp);
CREATE INDEX IF NOT EXISTS idx_log_level ON log(level);

CREATE INDEX IF NOT EXISTS idx_analytics_timestamp ON analytics(timestamp);
CREATE INDEX IF NOT EXISTS idx_analytics_metric_name ON analytics(metric_name);

CREATE INDEX IF NOT EXISTS idx_order_customer_id ON "order"(customer_id);
CREATE INDEX IF NOT EXISTS idx_order_status ON "order"(status);
CREATE INDEX IF NOT EXISTS idx_order_created_at ON "order"(created_at);

-- 创建默认管理员用户（密码：admin123，实际生产环境应使用更安全的密码）
INSERT INTO "user" (username, password, email, role, is_active) 
VALUES ('admin', '$2b$10$YourHashedPasswordHere', 'admin@example.com', 'admin', true)
ON CONFLICT (username) DO NOTHING;

-- 创建默认渠道配置
INSERT INTO channel (name, type, config, is_active) VALUES
('默认渠道', 'web', '{"url": "http://localhost:3000", "apiKey": "default"}', true),
('Shopify', 'shopify', '{"shopName": "your-shop", "apiKey": "your-api-key", "apiSecret": "your-api-secret"}', false),
('TikTok', 'tiktok', '{"appId": "your-app-id", "appSecret": "your-app-secret"}', false)
ON CONFLICT DO NOTHING;

-- 创建默认自动回复规则
INSERT INTO auto_reply (trigger_type, trigger_value, reply_content, is_active, priority) VALUES
('keyword', '你好', '您好！欢迎使用我们的客服系统，有什么可以帮助您的吗？', true, 1),
('keyword', '价格', '我们的产品价格根据型号和配置有所不同，请告诉我您感兴趣的具体产品，我可以为您提供详细报价。', true, 2),
('keyword', '发货', '我们通常在下单后1-3个工作日内发货，具体时间取决于您的地址和选择的物流方式。', true, 3),
('timeout', '300', '您好，我看到您有一段时间没有回复了。如果您还有其他问题，请随时告诉我！', true, 4)
ON CONFLICT DO NOTHING;