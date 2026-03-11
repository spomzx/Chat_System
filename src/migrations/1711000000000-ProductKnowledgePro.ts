import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductKnowledgePro1711000000000 implements MigrationInterface {
  name = 'ProductKnowledgePro1711000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') {
      return;
    }

    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_catalog" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar NOT NULL,
        "channel" varchar,
        "sku" varchar,
        "category" varchar,
        "enabled" boolean NOT NULL DEFAULT true,
        "metadata" text,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_knowledge" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "catalogId" uuid NOT NULL,
        "languageCode" varchar NOT NULL,
        "question" text NOT NULL,
        "answer" text NOT NULL,
        "tags" text,
        "enabled" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "fk_product_knowledge_catalog"
          FOREIGN KEY ("catalogId") REFERENCES "product_catalog"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_knowledge_chunk" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "knowledgeId" uuid NOT NULL,
        "languageCode" varchar NOT NULL,
        "chunkIndex" integer NOT NULL,
        "content" text NOT NULL,
        "tokenCount" integer NOT NULL DEFAULT 0,
        "embeddingModel" varchar,
        "embedding" text,
        "metadata" text,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "fk_product_knowledge_chunk_knowledge"
          FOREIGN KEY ("knowledgeId") REFERENCES "product_knowledge"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_product_catalog_channel" ON "product_catalog" ("channel")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_product_catalog_sku" ON "product_catalog" ("sku")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_product_knowledge_catalog" ON "product_knowledge" ("catalogId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_product_knowledge_language" ON "product_knowledge" ("languageCode")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_product_knowledge_chunk_knowledge" ON "product_knowledge_chunk" ("knowledgeId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_product_knowledge_chunk_language" ON "product_knowledge_chunk" ("languageCode")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') {
      return;
    }

    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_product_knowledge_chunk_language"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_product_knowledge_chunk_knowledge"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_product_knowledge_language"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_product_knowledge_catalog"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_product_catalog_sku"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_product_catalog_channel"`);

    await queryRunner.query(`DROP TABLE IF EXISTS "product_knowledge_chunk"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "product_knowledge"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "product_catalog"`);
  }
}
