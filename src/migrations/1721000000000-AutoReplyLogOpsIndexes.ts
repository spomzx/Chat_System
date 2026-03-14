import { MigrationInterface, QueryRunner } from 'typeorm';

export class AutoReplyLogOpsIndexes1721000000000 implements MigrationInterface {
  name = 'AutoReplyLogOpsIndexes1721000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_reply_log_createdAt" ON "auto_reply_log" ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_reply_log_intent" ON "auto_reply_log" ("intent")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_reply_log_sent" ON "auto_reply_log" ("sent")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_auto_reply_log_sent"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_auto_reply_log_intent"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_auto_reply_log_createdAt"`);
  }
}
