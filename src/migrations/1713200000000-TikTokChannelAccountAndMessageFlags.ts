import { MigrationInterface, QueryRunner, Table, TableColumn, TableIndex } from 'typeorm';

export class TikTokChannelAccountAndMessageFlags1713200000000
  implements MigrationInterface
{
  name = 'TikTokChannelAccountAndMessageFlags1713200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasChannelAccountTable = await queryRunner.hasTable('channel_account');
    if (!hasChannelAccountTable) {
      await queryRunner.createTable(
        new Table({
          name: 'channel_account',
          columns: [
            {
              name: 'id',
              type: 'varchar',
              isPrimary: true,
            },
            {
              name: 'channelType',
              type: 'varchar',
              length: '32',
            },
            {
              name: 'accountName',
              type: 'varchar',
              length: '128',
            },
            {
              name: 'externalAccountId',
              type: 'varchar',
              length: '128',
            },
            {
              name: 'shopId',
              type: 'varchar',
              length: '128',
              isNullable: true,
            },
            {
              name: 'status',
              type: 'varchar',
              length: '32',
              default: "'active'",
            },
            {
              name: 'accessToken',
              type: 'text',
              isNullable: true,
            },
            {
              name: 'tokenMetadataJson',
              type: 'text',
              isNullable: true,
            },
            {
              name: 'metadataJson',
              type: 'text',
              isNullable: true,
            },
            {
              name: 'createdAt',
              type: 'datetime',
              default: 'CURRENT_TIMESTAMP',
            },
            {
              name: 'updatedAt',
              type: 'datetime',
              default: 'CURRENT_TIMESTAMP',
            },
          ],
        }),
      );

      await queryRunner.createIndex(
        'channel_account',
        new TableIndex({
          name: 'IDX_channel_account_type_external',
          columnNames: ['channelType', 'externalAccountId'],
          isUnique: true,
        }),
      );
    }

    const hasIsSentSuccess = await queryRunner.hasColumn('message', 'isSentSuccess');
    if (!hasIsSentSuccess) {
      await queryRunner.addColumn(
        'message',
        new TableColumn({
          name: 'isSentSuccess',
          type: 'boolean',
          isNullable: true,
        }),
      );
    }

    const messageTable = await queryRunner.getTable('message');
    const hasIdempotentIndex = messageTable?.indices.some(
      (index) => index.name === 'IDX_message_external_channel_store',
    );
    if (!hasIdempotentIndex) {
      await queryRunner.createIndex(
        'message',
        new TableIndex({
          name: 'IDX_message_external_channel_store',
          columnNames: ['externalMessageId', 'channel', 'storeId'],
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const messageTable = await queryRunner.getTable('message');
    const hasIdempotentIndex = messageTable?.indices.some(
      (index) => index.name === 'IDX_message_external_channel_store',
    );
    if (hasIdempotentIndex) {
      await queryRunner.dropIndex('message', 'IDX_message_external_channel_store');
    }

    const hasIsSentSuccess = await queryRunner.hasColumn('message', 'isSentSuccess');
    if (hasIsSentSuccess) {
      await queryRunner.dropColumn('message', 'isSentSuccess');
    }

    const hasChannelAccountTable = await queryRunner.hasTable('channel_account');
    if (hasChannelAccountTable) {
      const table = await queryRunner.getTable('channel_account');
      const hasUniqueIndex = table?.indices.some(
        (index) => index.name === 'IDX_channel_account_type_external',
      );
      if (hasUniqueIndex) {
        await queryRunner.dropIndex(
          'channel_account',
          'IDX_channel_account_type_external',
        );
      }
      await queryRunner.dropTable('channel_account');
    }
  }
}
