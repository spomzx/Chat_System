import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiReplyFeedback1722000000000 implements MigrationInterface {
  name = 'AiReplyFeedback1722000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const dbType = queryRunner.connection.options.type as string;
    const isPostgres = dbType === 'postgres';

    if (isPostgres) {
      await queryRunner.query(`
        CREATE TABLE IF NOT EXISTS "ai_reply_feedback" (
          "id" SERIAL PRIMARY KEY,
          "conversationId" varchar NOT NULL,
          "messageId" varchar NOT NULL,
          "sourceType" varchar NOT NULL,
          "sourceId" varchar NOT NULL,
          "feedbackType" varchar NOT NULL,
          "originalSuggestionText" text,
          "finalSentText" text,
          "diffRatio" float,
          "sourceIntent" varchar,
          "operatorType" varchar NOT NULL DEFAULT 'agent',
          "operatorId" varchar,
          "reason" text,
          "createdAt" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
    } else {
      await queryRunner.query(`
        CREATE TABLE IF NOT EXISTS "ai_reply_feedback" (
          "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
          "conversationId" varchar NOT NULL,
          "messageId" varchar NOT NULL,
          "sourceType" varchar NOT NULL,
          "sourceId" varchar NOT NULL,
          "feedbackType" varchar NOT NULL,
          "originalSuggestionText" text,
          "finalSentText" text,
          "diffRatio" float,
          "sourceIntent" varchar,
          "operatorType" varchar NOT NULL DEFAULT 'agent',
          "operatorId" varchar,
          "reason" text,
          "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP)
        )
      `);
    }

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_reply_feedback_messageId" ON "ai_reply_feedback" ("messageId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_reply_feedback_source" ON "ai_reply_feedback" ("sourceType", "sourceId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_reply_feedback_type" ON "ai_reply_feedback" ("feedbackType")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_reply_feedback_createdAt" ON "ai_reply_feedback" ("createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_reply_feedback_createdAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_reply_feedback_type"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_reply_feedback_source"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_reply_feedback_messageId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_reply_feedback"`);
  }
}