import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from 'typeorm';

export class ConsoleStabilityReadCursor1713000000000 implements MigrationInterface {
  name = 'ConsoleStabilityReadCursor1713000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasLastReadMessageId = await queryRunner.hasColumn(
      'conversation',
      'lastReadMessageId',
    );

    if (!hasLastReadMessageId) {
      await queryRunner.addColumn(
        'conversation',
        new TableColumn({
          name: 'lastReadMessageId',
          type: 'varchar',
          isNullable: true,
        }),
      );
    }

    const table = await queryRunner.getTable('conversation');
    const hasIndex = table?.indices.some(
      (index) => index.name === 'IDX_conversation_lastMessageAt_id',
    );

    if (!hasIndex) {
      await queryRunner.createIndex(
        'conversation',
        new TableIndex({
          name: 'IDX_conversation_lastMessageAt_id',
          columnNames: ['lastMessageAt', 'id'],
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('conversation');
    const hasIndex = table?.indices.some(
      (index) => index.name === 'IDX_conversation_lastMessageAt_id',
    );

    if (hasIndex) {
      await queryRunner.dropIndex('conversation', 'IDX_conversation_lastMessageAt_id');
    }

    const hasLastReadMessageId = await queryRunner.hasColumn(
      'conversation',
      'lastReadMessageId',
    );

    if (hasLastReadMessageId) {
      await queryRunner.dropColumn('conversation', 'lastReadMessageId');
    }
  }
}
