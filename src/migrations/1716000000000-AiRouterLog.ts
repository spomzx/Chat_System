import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiRouterLog1716000000000 implements MigrationInterface {
  name = 'AiRouterLog1716000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const dbType = queryRunner.connection.options.type as string;
    const isPostgres = dbType === 'postgres';

    if (isPostgres) {
      await queryRunner.query(`
        CREATE TABLE IF NOT EXISTS "ai_router_log" (
          "id" SERIAL PRIMARY KEY,
          "messageId" varchar NOT NULL,
          "conversationId" varchar NOT NULL,
          "detectedIntent" varchar,
          "confidenceScore" float,
          "routeTarget" varchar,
          "toolName" varchar,
          "toolInputJson" text,
          "toolResultJson" text,
          "fallbackToHuman" boolean NOT NULL DEFAULT false,
          "reason" varchar,
          "errorMessage" varchar,
          "createdAt" TIMESTAMP NOT NULL DEFAULT now()
        )
      `);
    } else {
      await queryRunner.query(`
        CREATE TABLE IF NOT EXISTS "ai_router_log" (
          "id" integer PRIMARY KEY AUTOINCREMENT NOT NULL,
          "messageId" varchar NOT NULL,
          "conversationId" varchar NOT NULL,
          "detectedIntent" varchar,
          "confidenceScore" float,
          "routeTarget" varchar,
          "toolName" varchar,
          "toolInputJson" text,
          "toolResultJson" text,
          "fallbackToHuman" boolean NOT NULL DEFAULT 0,
          "reason" varchar,
          "errorMessage" varchar,
          "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP)
        )
      `);
    }

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_router_log_messageId" ON "ai_router_log" ("messageId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_router_log_conversationId" ON "ai_router_log" ("conversationId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_ai_router_log_createdAt" ON "ai_router_log" ("createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_router_log_createdAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_router_log_conversationId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_ai_router_log_messageId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_router_log"`);
  }
}
