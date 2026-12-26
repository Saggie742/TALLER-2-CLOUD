import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation, ValueTransformer } from 'typeorm';
import { Resource } from '../resources/resource.entity';

export enum UploadStatus {
  RECEIVING = 'receiving',
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

// PostgreSQL devuelve bigint como texto. El CHECK mantiene los bytes dentro
// del rango que JavaScript puede representar exactamente como number.
const bytesTransformer: ValueTransformer = {
  to: (value: number) => value,
  from: (value: string) => Number(value),
};

@Entity('uploads')
@Index('IDX_uploads_status_queue', ['status', 'lastQueuedAt'])
@Index('IDX_uploads_status_lease', ['status', 'leaseExpiresAt'])
@Check(
  'CHK_uploads_size',
  `"size_bytes" BETWEEN 0 AND ${Number.MAX_SAFE_INTEGER}`,
)
@Check('CHK_uploads_progress', '"received_bytes" BETWEEN 0 AND "size_bytes"')
@Check('CHK_uploads_attempts', '"attempts" >= 0')
@Check(
  'CHK_uploads_lease',
  `("lease_token" IS NULL AND "lease_expires_at" IS NULL) OR
   ("lease_token" IS NOT NULL AND "lease_expires_at" IS NOT NULL AND
    "status" IN ('receiving', 'processing', 'cancelled'))`,
)
@Check(
  'CHK_uploads_processing_lease',
  `"status" <> 'processing' OR "lease_token" IS NOT NULL`,
)
@Check(
  'CHK_uploads_received',
  `"status" NOT IN ('pending', 'processing', 'completed') OR
   "received_bytes" = "size_bytes"`,
)
@Check(
  'CHK_uploads_finished',
  `("status" IN ('completed', 'failed', 'cancelled')) =
   ("finished_at" IS NOT NULL)`,
)
export class Upload {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'resource_id', type: 'uuid' })
  resourceId!: string;

  // Un archivo tiene un registro de carga; eliminar el recurso elimina el registro.
  @OneToOne(() => Resource, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'resource_id' })
  resource!: Relation<Resource>;

  @Column({
    type: 'enum',
    enum: UploadStatus,
    enumName: 'upload_status',
    default: UploadStatus.RECEIVING,
  })
  status!: UploadStatus;

  @Column({
    name: 'content_type',
    type: 'varchar',
    length: 255,
    default: 'application/octet-stream',
  })
  contentType!: string;

  // Tamaño esperado, que se comprobará al recibir el archivo.
  @Column({ name: 'size_bytes', type: 'bigint', transformer: bytesTransformer })
  sizeBytes!: number;

  @Column({
    name: 'received_bytes',
    type: 'bigint',
    transformer: bytesTransformer,
    default: 0,
  })
  receivedBytes!: number;

  // Cuenta los intentos de procesamiento del worker.
  @Column({ type: 'integer', default: 0 })
  attempts!: number;

  // Identifica al proceso que tiene temporalmente asignada esta carga.
  @Column({ name: 'lease_token', type: 'uuid', nullable: true, select: false })
  leaseToken!: string | null;

  @Column({ name: 'lease_expires_at', type: 'timestamptz', nullable: true })
  leaseExpiresAt!: Date | null;

  // Permite volver a publicar trabajos pendientes si la cola se reinicia.
  @Column({ name: 'last_queued_at', type: 'timestamptz', nullable: true })
  lastQueuedAt!: Date | null;

  @Column({
    name: 'error_message',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  errorMessage!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt!: Date | null;
}