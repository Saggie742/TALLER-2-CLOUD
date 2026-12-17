import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('users')
@Check(
  'CHK_users_username_normalized',
  `"username" = lower(btrim("username")) AND char_length("username") > 0`,
)
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // Guardaremos los nombres en minúsculas, sin espacios exteriores.
  @Column({ type: 'varchar', length: 50, unique: true })
  username!: string;

  // El hash queda excluido de las consultas normales.
  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    select: false,
  })
  passwordHash!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
