import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableColumn,
  TableIndex,
} from 'typeorm';

export class TranslationMiddleware1712000000000 implements MigrationInterface {
  name = 'TranslationMiddleware1712000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.ensureConversationColumns(queryRunner);
    await this.ensureMessageColumns(queryRunner);
    await this.ensureTranslationRecordTable(queryRunner);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasRecordTable = await queryRunner.hasTable('translation_record');
    if (hasRecordTable) {
      await queryRunner.dropTable('translation_record');
    }

    await this.dropMessageColumns(queryRunner);
    await this.dropConversationColumns(queryRunner);
  }

  private async ensureConversationColumns(queryRunner: QueryRunner): Promise<void> {
    await this.addColumnIfMissing(
      queryRunner,
      'conversation',
      new TableColumn({ name: 'primaryLanguage', type: 'varchar', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'conversation',
      new TableColumn({ name: 'lastDetectedLanguage', type: 'varchar', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'conversation',
      new TableColumn({ name: 'translationProvider', type: 'varchar', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'conversation',
      new TableColumn({ name: 'translationMode', type: 'varchar', isNullable: true, default: "'auto'" }),
    );
  }

  private async ensureMessageColumns(queryRunner: QueryRunner): Promise<void> {
    await this.addColumnIfMissing(
      queryRunner,
      'message',
      new TableColumn({ name: 'originalContent', type: 'text', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'message',
      new TableColumn({ name: 'originalLanguage', type: 'varchar', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'message',
      new TableColumn({ name: 'displayContentZh', type: 'text', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'message',
      new TableColumn({ name: 'displayContentUserLang', type: 'text', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'message',
      new TableColumn({ name: 'translatedTargetLanguage', type: 'varchar', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'message',
      new TableColumn({ name: 'translationProvider', type: 'varchar', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'message',
      new TableColumn({ name: 'translationStatus', type: 'varchar', isNullable: true, default: "'pending'" }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'message',
      new TableColumn({ name: 'translationConfidence', type: 'float', isNullable: true }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      'message',
      new TableColumn({ name: 'isTranslationChecked', type: 'boolean', isNullable: true, default: 'false' }),
    );
  }

  private async ensureTranslationRecordTable(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.hasTable('translation_record');
    if (!exists) {
      await queryRunner.createTable(
        new Table({
          name: 'translation_record',
          columns: [
            { name: 'id', type: 'varchar', isPrimary: true, generationStrategy: 'uuid' },
            { name: 'messageId', type: 'varchar' },
            { name: 'conversationId', type: 'varchar' },
            { name: 'sourceLanguage', type: 'varchar', isNullable: true },
            { name: 'targetLanguage', type: 'varchar' },
            { name: 'sourceText', type: 'text' },
            { name: 'translatedText', type: 'text' },
            { name: 'providerName', type: 'varchar' },
            { name: 'providerModel', type: 'varchar', isNullable: true },
            { name: 'translationPurpose', type: 'varchar' },
            { name: 'confidenceScore', type: 'float', isNullable: true },
            { name: 'status', type: 'varchar' },
            { name: 'reviewStatus', type: 'varchar', default: "'pending'" },
            { name: 'reviewedBy', type: 'varchar', isNullable: true },
            { name: 'reviewNote', type: 'text', isNullable: true },
            { name: 'latencyMs', type: 'integer', isNullable: true },
            { name: 'errorMessage', type: 'text', isNullable: true },
            { name: 'createdAt', type: 'datetime', default: 'CURRENT_TIMESTAMP' },
            { name: 'updatedAt', type: 'datetime', default: 'CURRENT_TIMESTAMP' },
          ],
        }),
      );

      await queryRunner.createIndex(
        'translation_record',
        new TableIndex({ name: 'IDX_translation_record_messageId', columnNames: ['messageId'] }),
      );
      await queryRunner.createIndex(
        'translation_record',
        new TableIndex({ name: 'IDX_translation_record_conversationId', columnNames: ['conversationId'] }),
      );
      await queryRunner.createIndex(
        'translation_record',
        new TableIndex({ name: 'IDX_translation_record_status', columnNames: ['status'] }),
      );
    }
  }

  private async dropConversationColumns(queryRunner: QueryRunner): Promise<void> {
    await this.dropColumnIfExists(queryRunner, 'conversation', 'translationMode');
    await this.dropColumnIfExists(queryRunner, 'conversation', 'translationProvider');
    await this.dropColumnIfExists(queryRunner, 'conversation', 'lastDetectedLanguage');
    await this.dropColumnIfExists(queryRunner, 'conversation', 'primaryLanguage');
  }

  private async dropMessageColumns(queryRunner: QueryRunner): Promise<void> {
    await this.dropColumnIfExists(queryRunner, 'message', 'isTranslationChecked');
    await this.dropColumnIfExists(queryRunner, 'message', 'translationConfidence');
    await this.dropColumnIfExists(queryRunner, 'message', 'translationStatus');
    await this.dropColumnIfExists(queryRunner, 'message', 'translationProvider');
    await this.dropColumnIfExists(queryRunner, 'message', 'translatedTargetLanguage');
    await this.dropColumnIfExists(queryRunner, 'message', 'displayContentUserLang');
    await this.dropColumnIfExists(queryRunner, 'message', 'displayContentZh');
    await this.dropColumnIfExists(queryRunner, 'message', 'originalLanguage');
    await this.dropColumnIfExists(queryRunner, 'message', 'originalContent');
  }

  private async addColumnIfMissing(
    queryRunner: QueryRunner,
    tableName: string,
    column: TableColumn,
  ): Promise<void> {
    const exists = await queryRunner.hasColumn(tableName, column.name);
    if (!exists) {
      await queryRunner.addColumn(tableName, column);
    }
  }

  private async dropColumnIfExists(
    queryRunner: QueryRunner,
    tableName: string,
    columnName: string,
  ): Promise<void> {
    const exists = await queryRunner.hasColumn(tableName, columnName);
    if (exists) {
      await queryRunner.dropColumn(tableName, columnName);
    }
  }
}
