import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../users/user.entity';

// Archivos y carpetas comparten nombre, propietario y ubicación.
export enum ResourceType {
  FILE = 'file',
  FOLDER = 'folder',
}

@Entity('resources')
@Index('IDX_resources_owner_parent', ['ownerId', 'parentId'])
@Index('IDX_resources_deletion_requested', ['deletionRequestedAt'], {
  where: '"deletion_requested_at" IS NOT NULL',
})
@Check('CHK_resources_name_not_empty', 'char_length(btrim("name")) > 0')
@Check(
  'CHK_resources_not_own_parent',
  '"parent_id" IS NULL OR "parent_id" <> "id"',
)
export class Resource {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'enum', enum: ResourceType, enumName: 'resource_type' })
  type!: ResourceType;

  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  // La relación permite comprobar que el propietario existe.
  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_id' })
  owner!: Relation<User>;

  // null representa la raíz del espacio del propietario.
  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parentId!: string | null;

  // Una carpeta puede contener recursos de esta misma tabla.
  @ManyToOne(() => Resource, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'parent_id' })
  parent!: Relation<Resource> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  // Conserva el trabajo pendiente hasta completar la limpieza física.
  @Column({
    name: 'deletion_requested_at',
    type: 'timestamptz',
    nullable: true,
  })
  deletionRequestedAt!: Date | null;
}