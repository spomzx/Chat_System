import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiReplySuggestion1716100000000 implements MigrationInterface {
  name = 'AiReplySuggestion1716100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const dbType = queryRunner.connection.options.type as string;
    const isPostgres = dbType === 'postgres';

    if (isPostgres) {
      await queryRunner.query(`
        CREATE TABLE IF NOT EXISTS "ai_reply_suggestion" (
          "id" SERIAL PRIMARY KEY,
          "messageId" varchar NOT NULL,
          "conversationId" varchar NOT NULL,
          "detectedIntent" varchar NOT NULL,
          "routeTarget" varchar NOT NULL,
          "suggestionType" varchar NOT NULL,
          "suggestionTextZh" text NOT NULL,
          "suggestionTextUserLang" text,
          "targetLanguage" varchar,
          "suggestionConfidence" float NOT NULL,
          "generatedBy" varchar NOT NULL,
          "reason" varchar NOT NULL,
          "errorMessage" varchar,
          "createdAt" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
    } else {
      await queryRunner.query(`
        CREATE TABLE IF NOT EXISTS "ai_reply_suggestion" (
          "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
          "messageId" varchar NOT NULL,
          "conversationId" varchar NOT NULL,
          "detectedIntent" varchar NOT NULL,
          "routeTarget" varchar NOT NULL,
          "suggestionType" varchar NOT NULL,
          "suggestionTextZh" text NOT NULL,
          "suggestionTextUserLang" text,
          "targetLanguage" varchar,
          "suggestionConfidence" float NOT NULL,
          "generatedBy" varchar NOT NULL,
          "reason" varchar NOT NULL,
          "errorMessage" varchar,
          "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP)
        )
      `);
    }

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_reply_suggestion_messageId" ON "ai_reply_suggestion" ("messageId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_reply_suggestion_conversationId" ON "ai_reply_suggestion" ("conversationId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_reply_suggestion_createdAt" ON "ai_reply_suggestion" ("createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_reply_suggestion_createdAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_reply_suggestion_conversationId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_reply_suggestion_messageId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_reply_suggestion"`);
  }
}
