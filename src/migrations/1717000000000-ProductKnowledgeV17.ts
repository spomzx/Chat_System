import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class ProductKnowledgeV171717000000000 implements MigrationInterface {
  name = 'ProductKnowledgeV171717000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "products" (
        "id" varchar PRIMARY KEY NOT NULL,
        "productId" varchar NOT NULL UNIQUE,
        "sku" varchar NOT NULL UNIQUE,
        "productName" varchar NOT NULL,
        "category" varchar,
        "brand" varchar,
        "status" varchar NOT NULL DEFAULT ('active'),
        "createdAt" datetime NOT NULL DEFAULT (datetime('now')),
        "updatedAt" datetime NOT NULL DEFAULT (datetime('now'))
      )
    `);

    await this.addColumnIfMissing(
      queryRunner,
      'product_knowledge',
      new TableColumn({ name: 'productId', type: 'varchar', isNullable: true }),
    );

    await this.addColumnIfMissing(
      queryRunner,
      'product_knowledge_chunk',
      new TableColumn({ name: 'chunkText', type: 'text', isNullable: true }),
    );

    if (await queryRunner.hasTable('product_catalog')) {
      await queryRunner.query(`
        INSERT INTO "products" (
          "id", "productId", "sku", "productName", "category", "brand", "status", "createdAt", "updatedAt"
        )
        SELECT
          pc."id",
          COALESCE(NULLIF(pc."externalProductId", ''), pc."id"),
          COALESCE(NULLIF(pc."sku", ''), 'SKU-' || substr(pc."id", 1, 8)),
          COALESCE(NULLIF(pc."name", ''), 'Unknown Product'),
          pc."category",
          pc."brand",
          CASE WHEN lower(COALESCE(pc."status", 'active')) IN ('archived', 'inactive') THEN 'inactive' ELSE 'active' END,
          COALESCE(pc."createdAt", datetime('now')),
          COALESCE(pc."updatedAt", datetime('now'))
        FROM "product_catalog" pc
        WHERE NOT EXISTS (
          SELECT 1 FROM "products" p WHERE p."id" = pc."id"
        )
      `);

      if (await queryRunner.hasColumn('product_knowledge', 'catalogId')) {
        await queryRunner.query(`
          UPDATE "product_knowledge"
          SET "productId" = "catalogId"
          WHERE "productId" IS NULL AND "catalogId" IS NOT NULL
        `);
      }
    }

    await queryRunner.query(`
      UPDATE "product_knowledge_chunk"
      SET "chunkText" = COALESCE("chunkText", "content")
      WHERE "chunkText" IS NULL
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_products_productId" ON "products" ("productId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_products_sku" ON "products" ("sku")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_product_knowledge_productId" ON "product_knowledge" ("productId")`,
    );

    await this.seedDemoProducts(queryRunner);
    await this.seedDemoKnowledge(queryRunner);
    await this.seedDemoChunks(queryRunner);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_product_knowledge_productId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_products_sku"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_products_productId"`);

    if (await queryRunner.hasColumn('product_knowledge_chunk', 'chunkText')) {
      await queryRunner.dropColumn('product_knowledge_chunk', 'chunkText');
    }

    if (await queryRunner.hasColumn('product_knowledge', 'productId')) {
      await queryRunner.dropColumn('product_knowledge', 'productId');
    }

    await queryRunner.query(`DROP TABLE IF EXISTS "products"`);
  }

  private async seedDemoProducts(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "products" ("id", "productId", "sku", "productName", "category", "brand", "status")
      SELECT 'pkd-prod-ljb-001', 'LJB-001', 'LJB-001', 'Lunar Jade Bracelet', 'Bracelet', 'LunaCraft', 'active'
      WHERE NOT EXISTS (SELECT 1 FROM "products" WHERE "productId" = 'LJB-001')
    `);

    await queryRunner.query(`
      INSERT INTO "products" ("id", "productId", "sku", "productName", "category", "brand", "status")
      SELECT 'pkd-prod-cgb-002', 'CGB-002', 'CGB-002', 'Clover Glow Bracelet', 'Bracelet', 'CloverAura', 'active'
      WHERE NOT EXISTS (SELECT 1 FROM "products" WHERE "productId" = 'CGB-002')
    `);

    if (await queryRunner.hasTable('product_catalog')) {
      await queryRunner.query(`
        INSERT INTO "product_catalog" ("id", "name", "sku", "category", "brand", "status", "defaultLanguage", "sourceType", "enabled", "externalProductId", "createdAt", "updatedAt")
        SELECT 'pkd-prod-ljb-001', 'Lunar Jade Bracelet', 'LJB-001', 'Bracelet', 'LunaCraft', 'active', 'zh-CN', 'manual', 1, 'LJB-001', datetime('now'), datetime('now')
        WHERE NOT EXISTS (SELECT 1 FROM "product_catalog" WHERE "id" = 'pkd-prod-ljb-001')
      `);

      await queryRunner.query(`
        INSERT INTO "product_catalog" ("id", "name", "sku", "category", "brand", "status", "defaultLanguage", "sourceType", "enabled", "externalProductId", "createdAt", "updatedAt")
        SELECT 'pkd-prod-cgb-002', 'Clover Glow Bracelet', 'CGB-002', 'Bracelet', 'CloverAura', 'active', 'zh-CN', 'manual', 1, 'CGB-002', datetime('now'), datetime('now')
        WHERE NOT EXISTS (SELECT 1 FROM "product_catalog" WHERE "id" = 'pkd-prod-cgb-002')
      `);
    }
  }

  private async seedDemoKnowledge(queryRunner: QueryRunner): Promise<void> {
    const rows: Array<{
      id: string;
      productId: string;
      type: string;
      title: string;
      content: string;
      priority: number;
    }> = [
      {
        id: 'pkd-kg-ljb-desc',
        productId: 'pkd-prod-ljb-001',
        type: 'description',
        title: 'Lunar Jade Bracelet 商品介绍',
        content:
          'Lunar Jade Bracelet 采用温润色系设计，适合日常搭配与节日送礼。整体风格简洁优雅，适配多种穿搭场景。',
        priority: 10,
      },
      {
        id: 'pkd-kg-ljb-material',
        productId: 'pkd-prod-ljb-001',
        type: 'material',
        title: 'Lunar Jade Bracelet 材质说明',
        content:
          '主体为铜镀 18K 金并搭配仿和田玉质感珠件，正常佩戴不易掉色。建议避免长时间浸水和接触香水、酒精类化学品。',
        priority: 8,
      },
      {
        id: 'pkd-kg-ljb-size',
        productId: 'pkd-prod-ljb-001',
        type: 'size',
        title: 'Lunar Jade Bracelet 尺寸信息',
        content: '默认手围 15-17cm 可调节，手围较细或较粗用户可在下单备注中说明。',
        priority: 9,
      },
      {
        id: 'pkd-kg-ljb-gift',
        productId: 'pkd-prod-ljb-001',
        type: 'gift_suggestion',
        title: 'Lunar Jade Bracelet 送礼建议',
        content: '适合作为生日、纪念日和节日礼物，风格温和不挑年龄，礼盒包装可选。',
        priority: 6,
      },
      {
        id: 'pkd-kg-ljb-shipping',
        productId: 'pkd-prod-ljb-001',
        type: 'shipping',
        title: 'Lunar Jade Bracelet 物流时效',
        content: '通常 48 小时内完成发货，国际物流平均时效 5-7 个工作日，节假日会略有延迟。',
        priority: 5,
      },
      {
        id: 'pkd-kg-ljb-return',
        productId: 'pkd-prod-ljb-001',
        type: 'return_policy',
        title: 'Lunar Jade Bracelet 退换政策',
        content: '签收后 7 天内支持在平台规则内申请退换，需保持商品和包装完整。',
        priority: 7,
      },
      {
        id: 'pkd-kg-ljb-care',
        productId: 'pkd-prod-ljb-001',
        type: 'care',
        title: 'Lunar Jade Bracelet 保养建议',
        content: '佩戴后建议用软布擦拭后收纳，避免与硬物摩擦，可延长镀层与光泽寿命。',
        priority: 7,
      },
      {
        id: 'pkd-kg-ljb-faq',
        productId: 'pkd-prod-ljb-001',
        type: 'faq',
        title: 'Lunar Jade Bracelet 常见问答',
        content: '常见问题包括是否掉色、是否过敏、是否可调节。按正确佩戴和保养方式使用可稳定保持外观。',
        priority: 12,
      },
      {
        id: 'pkd-kg-cgb-desc',
        productId: 'pkd-prod-cgb-002',
        type: 'description',
        title: 'Clover Glow Bracelet 商品介绍',
        content: 'Clover Glow Bracelet 以四叶草元素为设计核心，适合通勤与约会场景，整体观感清新。',
        priority: 10,
      },
      {
        id: 'pkd-kg-cgb-material',
        productId: 'pkd-prod-cgb-002',
        type: 'material',
        title: 'Clover Glow Bracelet 材质说明',
        content: '采用不锈钢基材与环保电镀层，日常佩戴不易褪色，建议避免海水和高浓度清洁剂。',
        priority: 8,
      },
      {
        id: 'pkd-kg-cgb-size',
        productId: 'pkd-prod-cgb-002',
        type: 'size',
        title: 'Clover Glow Bracelet 尺寸信息',
        content: '链长约 16cm+3cm 延长链，可满足多数手围需求。',
        priority: 9,
      },
      {
        id: 'pkd-kg-cgb-gift',
        productId: 'pkd-prod-cgb-002',
        type: 'gift_suggestion',
        title: 'Clover Glow Bracelet 送礼建议',
        content: '四叶草寓意幸运，适合作为毕业、生日和纪念日礼物。',
        priority: 6,
      },
      {
        id: 'pkd-kg-cgb-shipping',
        productId: 'pkd-prod-cgb-002',
        type: 'shipping',
        title: 'Clover Glow Bracelet 物流时效',
        content: '通常 24-48 小时发货，国际线路平均 5-7 个工作日送达。',
        priority: 5,
      },
      {
        id: 'pkd-kg-cgb-return',
        productId: 'pkd-prod-cgb-002',
        type: 'return_policy',
        title: 'Clover Glow Bracelet 退换政策',
        content: '支持平台规则内退换货，建议签收后尽快检查商品状态。',
        priority: 7,
      },
      {
        id: 'pkd-kg-cgb-care',
        productId: 'pkd-prod-cgb-002',
        type: 'care',
        title: 'Clover Glow Bracelet 保养建议',
        content: '建议避免洗澡和运动时佩戴，收纳前擦干保持干燥。',
        priority: 7,
      },
      {
        id: 'pkd-kg-cgb-faq',
        productId: 'pkd-prod-cgb-002',
        type: 'faq',
        title: 'Clover Glow Bracelet 常见问答',
        content: '如担心过敏可先短时佩戴观察，若皮肤敏感建议减少与汗液长时间接触。',
        priority: 12,
      },
    ];

    for (const row of rows) {
      await queryRunner.query(
        `
        INSERT INTO "product_knowledge" (
          "id", "catalogId", "productId", "knowledgeType", "title", "content", "question", "answer", "languageCode", "priority", "createdAt", "updatedAt"
        )
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'zh-CN', ?, datetime('now'), datetime('now')
        WHERE NOT EXISTS (SELECT 1 FROM "product_knowledge" WHERE "id" = ?)
      `,
        [
          row.id,
          row.productId,
          row.productId,
          row.type,
          row.title,
          row.content,
          row.title,
          row.content,
          row.priority,
          row.id,
        ],
      );
    }
  }

  private async seedDemoChunks(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "product_knowledge_chunk" ("id", "knowledgeId", "languageCode", "chunkIndex", "chunkText", "content", "tokenCount", "embedding", "createdAt")
      SELECT 'pkd-chunk-' || replace(k."id", 'pkd-', ''), k."id", COALESCE(k."languageCode", 'zh-CN'), 0, substr(k."content", 1, 500), substr(k."content", 1, 500), 120, NULL, datetime('now')
      FROM "product_knowledge" k
      WHERE k."id" LIKE 'pkd-kg-%'
        AND NOT EXISTS (SELECT 1 FROM "product_knowledge_chunk" c WHERE c."knowledgeId" = k."id" AND c."chunkIndex" = 0)
    `);
  }

  private async addColumnIfMissing(
    queryRunner: QueryRunner,
    table: string,
    column: TableColumn,
  ): Promise<void> {
    if (!(await queryRunner.hasColumn(table, column.name))) {
      await queryRunner.addColumn(table, column);
    }
  }
}
