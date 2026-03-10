import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 创建用户表
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "user" (
        "id" INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        "username" VARCHAR(255) NOT NULL UNIQUE,
        "password" VARCHAR(255) NOT NULL,
        "email" VARCHAR(255),
        "role" VARCHAR(50) DEFAULT 'customer',
        "created_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updated_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "last_login_at" DATETIME,
        "is_active" BOOLEAN DEFAULT true
      )
    `);

    // 创建对话表
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "conversation" (
        "id" VARCHAR(255) PRIMARY KEY NOT NULL,
        "customer_id" VARCHAR(255),
        "customer_name" VARCHAR(255),
        "channel" VARCHAR(50),
        "channel_id" VARCHAR(255),
        "status" VARCHAR(50) DEFAULT 'open',
        "claimed_by" INTEGER REFERENCES "user"(id),
        "claimed_at" DATETIME,
        "last_message_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "created_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updated_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "closed_at" DATETIME,
        "close_reason" VARCHAR(255),
        "metadata" TEXT
      )
    `);

    // 创建消息表
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "message" (
        "id" VARCHAR(255) PRIMARY KEY NOT NULL,
        "conversation_id" VARCHAR(255) NOT NULL REFERENCES "conversation"(id) ON DELETE CASCADE,
        "sender_id" VARCHAR(255),
        "sender_name" VARCHAR(255),
        "content" TEXT,
        "type" VARCHAR(50) DEFAULT 'text',
        "status" VARCHAR(50) DEFAULT 'sent',
        "direction" VARCHAR(50),
        "channel" VARCHAR(50),
        "channel_message_id" VARCHAR(255),
        "sent_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "delivered_at" DATETIME,
        "read_at" DATETIME,
        "metadata" TEXT
      )
    `);

    // 创建AI聊天会话表
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_chat_session" (
        "id" VARCHAR(255) PRIMARY KEY NOT NULL,
        "conversation_id" VARCHAR(255),
        "user_id" VARCHAR(255),
        "customer_id" VARCHAR(255),
        "channel" VARCHAR(50),
        "status" VARCHAR(50) DEFAULT 'active',
        "type" VARCHAR(50) DEFAULT 'customer_service',
        "provider_id" VARCHAR(255),
        "model" VARCHAR(255),
        "system_prompt" TEXT,
        "context" TEXT,
        "metadata" TEXT,
        "created_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updated_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "completed_at" DATETIME,
        "total_messages" INTEGER DEFAULT 0,
        "total_tokens" INTEGER DEFAULT 0
      )
    `);

    // 创建AI提供商表
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_provider" (
        "id" VARCHAR(255) PRIMARY KEY NOT NULL,
        "name" VARCHAR(255) NOT NULL,
        "type" VARCHAR(50) NOT NULL,
        "config" TEXT,
        "is_active" BOOLEAN DEFAULT true,
        "priority" INTEGER DEFAULT 0,
        "created_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updated_at" DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 创建知识库表
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_knowledge_base" (
        "id" VARCHAR(255) PRIMARY KEY NOT NULL,
        "title" VARCHAR(255) NOT NULL,
        "content" TEXT NOT NULL,
        "category" VARCHAR(100),
        "tags" TEXT,
        "status" VARCHAR(50) DEFAULT 'draft',
        "created_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updated_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "published_at" DATETIME
      )
    `);

    // 创建意图表
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_intent" (
        "id" VARCHAR(255) PRIMARY KEY NOT NULL,
        "name" VARCHAR(255) NOT NULL,
        "description" TEXT,
        "type" VARCHAR(50) DEFAULT 'other',
        "patterns" TEXT,
        "responses" TEXT,
        "slots" TEXT,
        "is_active" BOOLEAN DEFAULT true,
        "priority" INTEGER DEFAULT 0,
        "created_at" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updated_at" DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 创建索引
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_conversation_status" ON "conversation" ("status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_conversation_channel" ON "conversation" ("channel")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_message_conversation_id" ON "message" ("conversation_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_chat_session_status" ON "ai_chat_session" ("status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_chat_session_user_id" ON "ai_chat_session" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_knowledge_base_status" ON "ai_knowledge_base" ("status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_intent_is_active" ON "ai_intent" ("is_active")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // 删除索引
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_intent_is_active"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_knowledge_base_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_chat_session_user_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_chat_session_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_message_conversation_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_conversation_channel"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_conversation_status"`);

    // 删除表
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_intent"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_knowledge_base"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_provider"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_chat_session"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "message"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "conversation"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user"`);
  }
}