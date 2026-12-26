import { Transform } from 'class-transformer';
import { IsEnum, IsString, Length } from 'class-validator';
import { PermissionRole } from '../permission.entity';

export class ShareResourceDto {
  // Usa el mismo nombre normalizado con el que se registró la cuenta.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: 'El nombre de usuario debe ser texto' })
  @Length(1, 50, {
    message: 'El nombre de usuario debe tener entre 1 y 50 caracteres',
  })
  username!: string;

  @IsEnum(PermissionRole, {
    message: 'El permiso debe ser read o edit',
  })
  role!: PermissionRole;
}