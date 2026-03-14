import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiRouterLogContextSize1716200000000 implements MigrationInterface {
  name = 'AiRouterLogContextSize1716200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ai_router_log" ADD COLUMN "contextSize" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // SQLite does not support DROP COLUMN; for Postgres we handle it
    const dbType = queryRunner.connection.options.type as string;
    if (dbType === 'postgres') {
      await queryRunner.query(
        `ALTER TABLE "ai_router_log" DROP COLUMN IF EXISTS "contextSize"`,
      );
    }
  }
}
