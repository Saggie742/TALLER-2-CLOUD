import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUploads1798243213081 implements MigrationInterface {
  name = 'CreateUploads1798243213081';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."upload_status" AS ENUM('receiving', 'pending', 'processing', 'completed', 'failed', 'cancelled')`,
    );
    await queryRunner.query(`CREATE TABLE "uploads" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "resource_id" uuid NOT NULL, "status" "public"."upload_status" NOT NULL DEFAULT 'receiving', "content_type" character varying(255) NOT NULL DEFAULT 'application/octet-stream', "size_bytes" bigint NOT NULL, "received_bytes" bigint NOT NULL DEFAULT '0', "attempts" integer NOT NULL DEFAULT '0', "lease_token" uuid, "lease_expires_at" TIMESTAMP WITH TIME ZONE, "last_queued_at" TIMESTAMP WITH TIME ZONE, "error_message" character varying(500), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "finished_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "REL_cb9ebd32d8c09b9f5121b750be" UNIQUE ("resource_id"), CONSTRAINT "CHK_uploads_finished" CHECK (("status" IN ('completed', 'failed', 'cancelled')) =
   ("finished_at" IS NOT NULL)), CONSTRAINT "CHK_uploads_received" CHECK ("status" NOT IN ('pending', 'processing', 'completed') OR
   "received_bytes" = "size_bytes"), CONSTRAINT "CHK_uploads_processing_lease" CHECK ("status" <> 'processing' OR "lease_token" IS NOT NULL), CONSTRAINT "CHK_uploads_lease" CHECK (("lease_token" IS NULL AND "lease_expires_at" IS NULL) OR
   ("lease_token" IS NOT NULL AND "lease_expires_at" IS NOT NULL AND
    "status" IN ('receiving', 'processing', 'cancelled'))), CONSTRAINT "CHK_uploads_attempts" CHECK ("attempts" >= 0), CONSTRAINT "CHK_uploads_progress" CHECK ("received_bytes" BETWEEN 0 AND "size_bytes"), CONSTRAINT "CHK_uploads_size" CHECK ("size_bytes" BETWEEN 0 AND 9007199254740991), CONSTRAINT "PK_d1781d1eedd7459314f60f39bd3" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX "IDX_uploads_status_lease" ON "uploads"  ("status", "lease_expires_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_uploads_status_queue" ON "uploads"  ("status", "last_queued_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "uploads" ADD CONSTRAINT "FK_cb9ebd32d8c09b9f5121b750be4" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "uploads" DROP CONSTRAINT "FK_cb9ebd32d8c09b9f5121b750be4"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_uploads_status_queue"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_uploads_status_lease"`);
    await queryRunner.query(`DROP TABLE "uploads"`);
    await queryRunner.query(`DROP TYPE "public"."upload_status"`);
  }
}
