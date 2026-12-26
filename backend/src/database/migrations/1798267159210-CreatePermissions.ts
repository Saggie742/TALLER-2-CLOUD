import { MigrationInterface, QueryRunner } from "typeorm";

export class CreatePermissions1798267159210 implements MigrationInterface {
    name = 'CreatePermissions1798267159210'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."permission_role" AS ENUM('read', 'edit')`);
        await queryRunner.query(`CREATE TABLE "permissions" ("resource_id" uuid NOT NULL, "user_id" uuid NOT NULL, "role" "public"."permission_role" NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a3a0d6db69fd5631ad006e68f59" PRIMARY KEY ("resource_id", "user_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_permissions_user" ON "permissions"  ("user_id") `);
        await queryRunner.query(`ALTER TABLE "permissions" ADD CONSTRAINT "FK_a5b7bf2f14f8df49fc610e9a8be" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "permissions" ADD CONSTRAINT "FK_03f05d2567b1421a6f294d69f45" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "permissions" DROP CONSTRAINT "FK_03f05d2567b1421a6f294d69f45"`);
        await queryRunner.query(`ALTER TABLE "permissions" DROP CONSTRAINT "FK_a5b7bf2f14f8df49fc610e9a8be"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_permissions_user"`);
        await queryRunner.query(`DROP TABLE "permissions"`);
        await queryRunner.query(`DROP TYPE "public"."permission_role"`);
    }

}
