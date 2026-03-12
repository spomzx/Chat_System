import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from 'typeorm';

/**
 * v1.4 Product Knowledge schema upgrade.
 *
 * Handles two scenarios:
 *   A) Fresh SQLite dev install — migration 1711000000000 skipped SQLite,
 *      so tables do not exist yet → CREATE TABLE with all v1.4 columns.
 *   B) Existing PostgreSQL install — tables exist from 1711000000000
 *      → ALTER TABLE / ADD COLUMN for every new v1.4 field.
 */
export class ProductKnowledgeV141714000000000 implements MigrationInterface {
  name = 'ProductKnowledgeV141714000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const dbType = queryRunner.connection.options.type as string;
    const isSQLite = dbType === 'sqlite' || dbType === 'better-sqlite3';
    const isPostgres = dbType === 'postgres';

    const catalogExists = await queryRunner.hasTable('product_catalog');

    if (!catalogExists) {
      // ── Fresh install (typically SQLite dev) ────────────────────────────
      await this.createFresh(queryRunner, isSQLite, isPostgres);
    } else {
      // ── Upgrade existing install ─────────────────────────────────────────
      await this.upgradeExisting(queryRunner);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Fresh CREATE TABLE (all v1.4 columns in one shot)
  // ─────────────────────────────────────────────────────────────────────────

  private async createFresh(
    queryRunner: QueryRunner,
    isSQLite: boolean,
    isPostgres: boolean,
  ): Promise<void> {
    if (isPostgres) {
      await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);
    }

    const uuidType = isPostgres ? 'uuid' : 'TEXT';
    const uuidDefault = isPostgres ? ' DEFAULT gen_random_uuid()' : '';
    const tsType = isPostgres ? 'TIMESTAMP' : 'DATETIME';
    const tsDefault = isPostgres ? 'now()' : "CURRENT_TIMESTAMP";
    const boolType = isPostgres ? 'boolean' : 'INTEGER';
    const intType = 'integer';

    // product_catalog
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_catalog" (
        "id" ${uuidType} PRIMARY KEY${uuidDefault},
        "name" varchar NOT NULL,
        "channel" varchar,
        "sku" varchar,
        "category" varchar,
        "enabled" ${boolType} NOT NULL DEFAULT ${isSQLite ? '1' : 'true'},
        "metadata" text,
        "externalProductId" varchar,
        "channelAccountId" varchar,
        "slug" varchar,
        "brand" varchar,
        "status" varchar NOT NULL DEFAULT 'active',
        "defaultLanguage" varchar NOT NULL DEFAULT 'zh-CN',
        "sourceType" varchar NOT NULL DEFAULT 'manual',
        "createdAt" ${tsType} NOT NULL DEFAULT ${tsDefault},
        "updatedAt" ${tsType} NOT NULL DEFAULT ${tsDefault}
      )
    `);

    // product_knowledge
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_knowledge" (
        "id" ${uuidType} PRIMARY KEY${uuidDefault},
        "catalogId" ${uuidType} NOT NULL,
        "languageCode" varchar NOT NULL,
        "knowledgeType" varchar NOT NULL DEFAULT 'description',
        "title" text,
        "content" text,
        "plainTextContent" text,
        "question" text NOT NULL DEFAULT '',
        "answer" text NOT NULL DEFAULT '',
        "tags" text,
        "enabled" ${boolType} NOT NULL DEFAULT ${isSQLite ? '1' : 'true'},
        "isActive" ${boolType} NOT NULL DEFAULT ${isSQLite ? '1' : 'true'},
        "priority" ${intType} NOT NULL DEFAULT 100,
        "sourceType" varchar NOT NULL DEFAULT 'manual',
        "version" ${intType} NOT NULL DEFAULT 1,
        "createdAt" ${tsType} NOT NULL DEFAULT ${tsDefault},
        "updatedAt" ${tsType} NOT NULL DEFAULT ${tsDefault},
        CONSTRAINT "fk_pk_catalog"
          FOREIGN KEY ("catalogId") REFERENCES "product_catalog"("id") ON DELETE CASCADE
      )
    `);

    // product_knowledge_chunk
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "product_knowledge_chunk" (
        "id" ${uuidType} PRIMARY KEY${uuidDefault},
        "knowledgeId" ${uuidType} NOT NULL,
        "languageCode" varchar NOT NULL,
        "chunkIndex" ${intType} NOT NULL,
        "content" text NOT NULL,
        "keywords" text,
        "tokenCount" ${intType} NOT NULL DEFAULT 0,
        "embeddingModel" varchar,
        "embedding" text,
        "metadata" text,
        "createdAt" ${tsType} NOT NULL DEFAULT ${tsDefault},
        "updatedAt" ${tsType} NOT NULL DEFAULT ${tsDefault},
        CONSTRAINT "fk_pk_chunk_knowledge"
          FOREIGN KEY ("knowledgeId") REFERENCES "product_knowledge"("id") ON DELETE CASCADE
      )
    `);

    await this.createIndexes(queryRunner, isPostgres);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Upgrade existing install: ADD COLUMN for each new v1.4 field
  // ─────────────────────────────────────────────────────────────────────────

  private async upgradeExisting(queryRunner: QueryRunner): Promise<void> {
    // product_catalog new columns
    await this.addColumnIfMissing(queryRunner, 'product_catalog', new TableColumn({
      name: 'externalProductId', type: 'varchar', isNullable: true,
    }));
    await this.addColumnIfMissing(queryRunner, 'product_catalog', new TableColumn({
      name: 'channelAccountId', type: 'varchar', isNullable: true,
    }));
    await this.addColumnIfMissing(queryRunner, 'product_catalog', new TableColumn({
      name: 'slug', type: 'varchar', isNullable: true,
    }));
    await this.addColumnIfMissing(queryRunner, 'product_catalog', new TableColumn({
      name: 'brand', type: 'varchar', isNullable: true,
    }));
    await this.addColumnIfMissing(queryRunner, 'product_catalog', new TableColumn({
      name: 'status', type: 'varchar', isNullable: false, default: "'active'",
    }));
    await this.addColumnIfMissing(queryRunner, 'product_catalog', new TableColumn({
      name: 'defaultLanguage', type: 'varchar', isNullable: false, default: "'zh-CN'",
    }));
    await this.addColumnIfMissing(queryRunner, 'product_catalog', new TableColumn({
      name: 'sourceType', type: 'varchar', isNullable: false, default: "'manual'",
    }));

    // product_knowledge new columns
    await this.addColumnIfMissing(queryRunner, 'product_knowledge', new TableColumn({
      name: 'knowledgeType', type: 'varchar', isNullable: false, default: "'description'",
    }));
    await this.addColumnIfMissing(queryRunner, 'product_knowledge', new TableColumn({
      name: 'title', type: 'text', isNullable: true,
    }));
    await this.addColumnIfMissing(queryRunner, 'product_knowledge', new TableColumn({
      name: 'content', type: 'text', isNullable: true,
    }));
    await this.addColumnIfMissing(queryRunner, 'product_knowledge', new TableColumn({
      name: 'plainTextContent', type: 'text', isNullable: true,
    }));
    await this.addColumnIfMissing(queryRunner, 'product_knowledge', new TableColumn({
      name: 'isActive', type: 'boolean', isNullable: false, default: 'true',
    }));
    await this.addColumnIfMissing(queryRunner, 'product_knowledge', new TableColumn({
      name: 'priority', type: 'integer', isNullable: false, default: '100',
    }));
    await this.addColumnIfMissing(queryRunner, 'product_knowledge', new TableColumn({
      name: 'sourceType', type: 'varchar', isNullable: false, default: "'manual'",
    }));
    await this.addColumnIfMissing(queryRunner, 'product_knowledge', new TableColumn({
      name: 'version', type: 'integer', isNullable: false, default: '1',
    }));

    // product_knowledge_chunk new columns
    await this.addColumnIfMissing(queryRunner, 'product_knowledge_chunk', new TableColumn({
      name: 'keywords', type: 'text', isNullable: true,
    }));

    const isPostgres = queryRunner.connection.options.type === 'postgres';
    await this.createIndexes(queryRunner, isPostgres);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Shared helpers
  // ─────────────────────────────────────────────────────────────────────────

  private async addColumnIfMissing(
    queryRunner: QueryRunner,
    table: string,
    column: TableColumn,
  ): Promise<void> {
    const exists = await queryRunner.hasColumn(table, column.name);
    if (!exists) {
      await queryRunner.addColumn(table, column);
    }
  }

  private async createIndexes(queryRunner: QueryRunner, isPostgres: boolean): Promise<void> {
    const existingIndexes = isPostgres
      ? await queryRunner.query(
          `SELECT indexname FROM pg_indexes WHERE schemaname = 'public'`,
        ).then((rows: Array<{ indexname: string }>) => rows.map((r) => r.indexname))
      : [];

    const indexExists = (name: string): boolean =>
      isPostgres ? existingIndexes.includes(name) : false;

    const indexes: Array<{ name: string; table: string; columns: string[] }> = [
      { name: 'idx_product_catalog_channel', table: 'product_catalog', columns: ['channel'] },
      { name: 'idx_product_catalog_sku', table: 'product_catalog', columns: ['sku'] },
      { name: 'idx_product_catalog_status', table: 'product_catalog', columns: ['status'] },
      { name: 'idx_product_knowledge_catalog', table: 'product_knowledge', columns: ['catalogId'] },
      { name: 'idx_product_knowledge_language', table: 'product_knowledge', columns: ['languageCode'] },
      { name: 'idx_product_knowledge_type', table: 'product_knowledge', columns: ['knowledgeType'] },
      { name: 'idx_product_knowledge_active', table: 'product_knowledge', columns: ['isActive'] },
      { name: 'idx_product_knowledge_chunk_knowledge', table: 'product_knowledge_chunk', columns: ['knowledgeId'] },
      { name: 'idx_product_knowledge_chunk_language', table: 'product_knowledge_chunk', columns: ['languageCode'] },
    ];

    for (const idx of indexes) {
      if (indexExists(idx.name)) continue;
      await queryRunner.createIndex(
        idx.table,
        new TableIndex({ name: idx.name, columnNames: idx.columns }),
      );
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Down migration
  // ─────────────────────────────────────────────────────────────────────────

  public async down(queryRunner: QueryRunner): Promise<void> {
    const catalogExists = await queryRunner.hasTable('product_catalog');
    if (!catalogExists) return;

    // Drop indexes
    for (const [table, name] of [
      ['product_knowledge_chunk', 'idx_product_knowledge_chunk_language'],
      ['product_knowledge_chunk', 'idx_product_knowledge_chunk_knowledge'],
      ['product_knowledge', 'idx_product_knowledge_active'],
      ['product_knowledge', 'idx_product_knowledge_type'],
      ['product_knowledge', 'idx_product_knowledge_language'],
      ['product_knowledge', 'idx_product_knowledge_catalog'],
      ['product_catalog', 'idx_product_catalog_status'],
      ['product_catalog', 'idx_product_catalog_sku'],
      ['product_catalog', 'idx_product_catalog_channel'],
    ] as const) {
      try {
        await queryRunner.dropIndex(table, name);
      } catch {
        // ignore if index didn't exist
      }
    }

    // Drop v1.4 columns added to existing tables
    const v14CatalogCols = ['externalProductId', 'channelAccountId', 'slug', 'brand', 'status', 'defaultLanguage', 'sourceType'];
    const v14KnowledgeCols = ['knowledgeType', 'title', 'content', 'plainTextContent', 'isActive', 'priority', 'sourceType', 'version'];
    const v14ChunkCols = ['keywords'];

    for (const col of v14CatalogCols) {
      if (await queryRunner.hasColumn('product_catalog', col)) {
        await queryRunner.dropColumn('product_catalog', col);
      }
    }
    for (const col of v14KnowledgeCols) {
      if (await queryRunner.hasColumn('product_knowledge', col)) {
        await queryRunner.dropColumn('product_knowledge', col);
      }
    }
    for (const col of v14ChunkCols) {
      if (await queryRunner.hasColumn('product_knowledge_chunk', col)) {
        await queryRunner.dropColumn('product_knowledge_chunk', col);
      }
    }
  }
}
