import { Transform } from 'class-transformer';
import {
  IsInt,
  IsMimeType,
  IsNotIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class CreateUploadDto {
  // Nombre visible del archivo; no se utilizará como ruta de almacenamiento.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'El nombre debe ser texto' })
  @Length(1, 255, { message: 'El nombre debe tener entre 1 y 255 caracteres' })
  @Matches(/^[^/\\\p{Cc}]+$/u, {
    message: 'El nombre no puede contener barras ni caracteres de control',
  })
  @IsNotIn(['.', '..'], { message: 'El nombre no puede ser . ni ..' })
  name!: string;

  // Si se omite o es null, el archivo quedará en la raíz del usuario.
  @IsOptional()
  @IsUUID('4', { message: 'parentId debe ser un UUID válido' })
  parentId?: string | null;

  // El tamaño declarado se comprobará contra los bytes recibidos.
  @IsInt({ message: 'sizeBytes debe ser un número entero' })
  @Min(0, { message: 'sizeBytes no puede ser negativo' })
  @Max(Number.MAX_SAFE_INTEGER, {
    message: 'sizeBytes supera el rango admitido',
  })
  sizeBytes!: number;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: 'contentType debe ser texto' })
  @Length(1, 255, {
    message: 'contentType debe tener entre 1 y 255 caracteres',
  })
  @IsMimeType({ message: 'contentType debe ser un tipo MIME válido' })
  contentType = 'application/octet-stream';
}