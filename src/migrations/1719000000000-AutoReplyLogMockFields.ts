import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * v1.8.1 AutoReplyLog 扩展字段：支持 mock/sandbox sender 审计
 *
 * 新增字段：
 *   - externalMessageId: 渠道外部消息 ID（mock 为 mock_xxx，真实为 TikTok msgId）
 *   - provider: 发送提供商（mock / tiktok / shopify）
 *   - errorMessage: 发送失败时的错误信息
 *   - sentAt: 实际发送时间
 */
export class AutoReplyLogMockFields1719000000000 implements MigrationInterface {
  name = 'AutoReplyLogMockFields1719000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // SQLite 使用 ALTER TABLE ADD COLUMN 逐列添加
    await queryRunner.query(
      `ALTER TABLE "auto_reply_log" ADD COLUMN "externalMessageId" VARCHAR`,
    );
    await queryRunner.query(
      `ALTER TABLE "auto_reply_log" ADD COLUMN "provider" VARCHAR`,
    );
    await queryRunner.query(
      `ALTER TABLE "auto_reply_log" ADD COLUMN "errorMessage" TEXT`,
    );
    await queryRunner.query(
      `ALTER TABLE "auto_reply_log" ADD COLUMN "sentAt" DATETIME`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_reply_log_provider"
       ON "auto_reply_log" ("provider")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // SQLite 不支持 DROP COLUMN；重建表是标准做法，此处仅删索引防止冲突
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_auto_reply_log_provider"`,
    );
    // 字段无法回滚（SQLite 限制）
  }
}
