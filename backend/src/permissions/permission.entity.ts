import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Resource } from '../resources/resource.entity';
import { User } from '../users/user.entity';

export enum PermissionRole {
  READ = 'read',
  EDIT = 'edit',
}

@Entity('permissions')
@Index('IDX_permissions_user', ['userId'])
export class Permission {
  // La clave compuesta permite un único permiso directo por recurso y usuario.
  @PrimaryColumn({ name: 'resource_id', type: 'uuid' })
  resourceId!: string;

  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId!: string;

  // Al eliminar el recurso, sus permisos dejan de existir.
  @ManyToOne(() => Resource, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'resource_id' })
  resource!: Relation<Resource>;

  // Este usuario recibe el acceso; el propietario está definido en resources.
  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>;

  @Column({
    type: 'enum',
    enum: PermissionRole,
    enumName: 'permission_role',
  })
  role!: PermissionRole;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
  })
  updatedAt!: Date;
}