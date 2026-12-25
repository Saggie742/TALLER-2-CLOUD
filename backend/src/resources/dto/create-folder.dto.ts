import { Transform } from 'class-transformer';
import {
  IsNotIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';

export class CreateFolderDto {
  // Quita espacios exteriores antes de validar el nombre.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'El nombre debe ser texto' })
  @Length(1, 255, {
    message: 'El nombre debe tener entre 1 y 255 caracteres',
  })
  @Matches(/^[^/\\\p{Cc}]+$/u, {
    message: 'El nombre no puede contener barras ni caracteres de control',
  })
  @IsNotIn(['.', '..'], { message: 'El nombre no puede ser . ni ..' })
  name!: string;

  // Omitido o null representa la raíz; otro valor debe ser un UUID válido.
  @IsOptional()
  @IsUUID('4', { message: 'parentId debe ser un UUID válido' })
  parentId?: string | null;
}