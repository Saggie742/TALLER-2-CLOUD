import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateResources1798232022681 implements MigrationInterface {
  name = 'CreateResources1798232022681';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."resource_type" AS ENUM('file', 'folder')`,
    );
    await queryRunner.query(
      `CREATE TABLE "resources" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(255) NOT NULL, "type" "public"."resource_type" NOT NULL, "owner_id" uuid NOT NULL, "parent_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_resources_not_own_parent" CHECK ("parent_id" IS NULL OR "parent_id" <> "id"), CONSTRAINT "CHK_resources_name_not_empty" CHECK (char_length(btrim("name")) > 0), CONSTRAINT "PK_632484ab9dff41bba94f9b7c85e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_resources_owner_parent" ON "resources"  ("owner_id", "parent_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "resources" ADD CONSTRAINT "FK_a417f48b883e7efb9ae90a7bcb3" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "resources" ADD CONSTRAINT "FK_138ac50bdb6c58b1bb53ed3dd98" FOREIGN KEY ("parent_id") REFERENCES "resources"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "resources" DROP CONSTRAINT "FK_138ac50bdb6c58b1bb53ed3dd98"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resources" DROP CONSTRAINT "FK_a417f48b883e7efb9ae90a7bcb3"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_resources_owner_parent"`);
    await queryRunner.query(`DROP TABLE "resources"`);
    await queryRunner.query(`DROP TYPE "public"."resource_type"`);
  }
}
