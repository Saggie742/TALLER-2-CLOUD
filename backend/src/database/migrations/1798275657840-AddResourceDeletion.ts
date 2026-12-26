import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddResourceDeletion1798275657840 implements MigrationInterface {
  name = 'AddResourceDeletion1798275657840';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "resources" ADD "deletion_requested_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_resources_deletion_requested" ON "resources"  ("deletion_requested_at") WHERE "deletion_requested_at" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_resources_deletion_requested"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resources" DROP COLUMN "deletion_requested_at"`,
    );
  }
}