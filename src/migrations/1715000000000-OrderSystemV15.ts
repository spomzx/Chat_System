import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * v1.5 Order System
 *
 * Creates:
 *   - orders_v15       (new clean order table)
 *   - order_items      (line items)
 *   - shipments        (tracking / logistics)
 *   - refunds          (refund records)
 *
 * Uses IF NOT EXISTS guards so the migration is safe to rerun.
 * Inserts minimal demo data at the end.
 */
export class OrderSystemV151715000000000 implements MigrationInterface {
  name = 'OrderSystemV151715000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    /* ── orders_v15 ──────────────────────────────────────────────── */
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "orders_v15" (
        "id"             varchar PRIMARY KEY NOT NULL,
        "orderNumber"    varchar UNIQUE NOT NULL,
        "channel"        varchar NOT NULL DEFAULT 'manual',
        "channelOrderId" varchar,
        "customerName"   varchar NOT NULL DEFAULT '',
        "customerEmail"  varchar,
        "customerPhone"  varchar,
        "status"         varchar NOT NULL DEFAULT 'pending',
        "currency"       varchar NOT NULL DEFAULT 'USD',
        "totalAmount"    decimal(12,2) NOT NULL DEFAULT 0,
        "createdAt"      datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        "updatedAt"      datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_orders_v15_orderNumber"
        ON "orders_v15" ("orderNumber")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_orders_v15_status"
        ON "orders_v15" ("status")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_orders_v15_customerEmail"
        ON "orders_v15" ("customerEmail")
    `);

    /* ── order_items ─────────────────────────────────────────────── */
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_items" (
        "id"          varchar PRIMARY KEY NOT NULL,
        "orderId"     varchar NOT NULL,
        "productId"   varchar,
        "productName" varchar NOT NULL DEFAULT '',
        "sku"         varchar,
        "quantity"    integer NOT NULL DEFAULT 1,
        "price"       decimal(12,2) NOT NULL DEFAULT 0,
        "createdAt"   datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        CONSTRAINT "fk_order_items_order"
          FOREIGN KEY ("orderId") REFERENCES "orders_v15"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_order_items_orderId"
        ON "order_items" ("orderId")
    `);

    /* ── shipments ────────────────────────────────────────────────── */
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "shipments" (
        "id"             varchar PRIMARY KEY NOT NULL,
        "orderId"        varchar NOT NULL,
        "carrier"        varchar,
        "trackingNumber" varchar,
        "status"         varchar NOT NULL DEFAULT 'pending',
        "shippedAt"      datetime,
        "deliveredAt"    datetime,
        "createdAt"      datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        CONSTRAINT "fk_shipments_order"
          FOREIGN KEY ("orderId") REFERENCES "orders_v15"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_shipments_orderId"
        ON "shipments" ("orderId")
    `);

    /* ── refunds ─────────────────────────────────────────────────── */
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "refunds" (
        "id"        varchar PRIMARY KEY NOT NULL,
        "orderId"   varchar NOT NULL,
        "amount"    decimal(12,2) NOT NULL DEFAULT 0,
        "reason"    varchar,
        "status"    varchar NOT NULL DEFAULT 'pending',
        "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP),
        CONSTRAINT "fk_refunds_order"
          FOREIGN KEY ("orderId") REFERENCES "orders_v15"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_refunds_orderId"
        ON "refunds" ("orderId")
    `);

    /* ── Demo data ───────────────────────────────────────────────── */
    const orderId = 'demo-order-tk10001-0000-000000000001';

    const alreadyExists = await queryRunner.query(
      `SELECT id FROM "orders_v15" WHERE id = ? LIMIT 1`,
      [orderId],
    );
    if (alreadyExists && alreadyExists.length > 0) return;

    // Order
    await queryRunner.query(
      `INSERT INTO "orders_v15"
         ("id","orderNumber","channel","channelOrderId","customerName",
          "customerEmail","customerPhone","status","currency","totalAmount")
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        orderId,
        'TK10001',
        'tiktok',
        'TKTK-EXT-10001',
        'John Smith',
        'john@example.com',
        '123456789',
        'shipped',
        'USD',
        49.99,
      ],
    );

    // Order Item
    await queryRunner.query(
      `INSERT INTO "order_items"
         ("id","orderId","productName","sku","quantity","price")
       VALUES (?,?,?,?,?,?)`,
      [
        'demo-item-ljb001-0000-000000000001',
        orderId,
        'Lunar Jade Bracelet',
        'LJB-001',
        1,
        49.99,
      ],
    );

    // Shipment
    await queryRunner.query(
      `INSERT INTO "shipments"
         ("id","orderId","carrier","trackingNumber","status","shippedAt")
       VALUES (?,?,?,?,?,?)`,
      [
        'demo-ship-dhl001-0000-000000000001',
        orderId,
        'DHL',
        'DHL12345678',
        'in_transit',
        '2026-03-10T08:00:00.000Z',
      ],
    );

    // Refund (demo — amount 0, pending)
    await queryRunner.query(
      `INSERT INTO "refunds"
         ("id","orderId","amount","reason","status")
       VALUES (?,?,?,?,?)`,
      [
        'demo-refund-0001-0000-000000000001',
        orderId,
        0,
        'No refund requested',
        'pending',
      ],
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_refunds_orderId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "refunds"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_shipments_orderId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "shipments"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_order_items_orderId"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "order_items"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_orders_v15_customerEmail"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_orders_v15_status"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_orders_v15_orderNumber"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "orders_v15"`);
  }
}
