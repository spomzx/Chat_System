import { MigrationInterface, QueryRunner } from 'typeorm';

export class AutoReplyConfig1720000000000 implements MigrationInterface {
  name = 'AutoReplyConfig1720000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "auto_reply_config" (
        "id"          INTEGER PRIMARY KEY AUTOINCREMENT,
        "configKey"   VARCHAR NOT NULL UNIQUE,
        "configValue" TEXT NOT NULL,
        "description" VARCHAR,
        "updatedAt"   DATETIME NOT NULL DEFAULT (datetime('now'))
      )
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_ENABLED', 'false', 'Global auto reply switch')
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_CONFIDENCE_THRESHOLD', '0.75', 'Minimum confidence score required for auto reply')
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_COOLDOWN_SECONDS', '30', 'Cooldown window per conversation in seconds')
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_MAX_PER_CONVERSATION', '3', 'Max auto reply count allowed per conversation')
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_ALLOWED_INTENTS', '["PRODUCT_KNOWLEDGE"]', 'Allowed intents for auto reply')
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_BLOCKED_INTENTS', '["ORDER_QUERY","HUMAN_AGENT"]', 'Blocked intents for auto reply')
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_WHITELIST_CONVERSATIONS', '[]', 'Whitelist conversation IDs')
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_BLACKLIST_CONVERSATIONS', '[]', 'Blacklist conversation IDs')
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_ALLOWED_CHANNELS', '[]', 'Allowed channels')
    `);

    await queryRunner.query(`
      INSERT OR IGNORE INTO "auto_reply_config" ("configKey", "configValue", "description")
      VALUES ('AUTO_REPLY_BLOCKED_CHANNELS', '[]', 'Blocked channels')
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "auto_reply_config"`);
  }
}
