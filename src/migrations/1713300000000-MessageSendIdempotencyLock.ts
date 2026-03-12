import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class MessageSendIdempotencyLock1713300000000
  implements MigrationInterface
{
  name = 'MessageSendIdempotencyLock1713300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasSendLockUntil = await queryRunner.hasColumn('message', 'sendLockUntil');
    if (!hasSendLockUntil) {
      await queryRunner.addColumn(
        'message',
        new TableColumn({
          name: 'sendLockUntil',
          type: 'datetime',
          isNullable: true,
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasSendLockUntil = await queryRunner.hasColumn('message', 'sendLockUntil');
    if (hasSendLockUntil) {
      await queryRunner.dropColumn('message', 'sendLockUntil');
    }
  }
}
