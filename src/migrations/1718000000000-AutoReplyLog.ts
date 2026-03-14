import { MigrationInterface, QueryRunner } from 'typeorm';

export class AutoReplyLog1718000000000 implements MigrationInterface {
  name = 'AutoReplyLog1718000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "auto_reply_log" (
        "id"              INTEGER PRIMARY KEY AUTOINCREMENT,
        "conversationId"  VARCHAR NOT NULL,
        "messageId"       VARCHAR NOT NULL,
        "intent"          VARCHAR NOT NULL,
        "toolName"        VARCHAR,
        "replyText"       TEXT,
        "replyLanguage"   VARCHAR,
        "confidenceScore" FLOAT NOT NULL DEFAULT 0,
        "policyDecision"  VARCHAR NOT NULL,
        "sent"            BOOLEAN NOT NULL DEFAULT 0,
        "createdAt"       DATETIME NOT NULL DEFAULT (datetime('now'))
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_reply_log_conversationId"
       ON "auto_reply_log" ("conversationId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_reply_log_messageId"
       ON "auto_reply_log" ("messageId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_reply_log_sent_createdAt"
       ON "auto_reply_log" ("conversationId", "sent", "createdAt")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "auto_reply_log"`);
  }
}
