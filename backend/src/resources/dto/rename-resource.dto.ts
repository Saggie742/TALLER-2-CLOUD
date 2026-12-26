import { Transform } from 'class-transformer';
import { IsNotIn, IsString, Length, Matches } from 'class-validator';

export class RenameResourceDto {
  // Renombrar modifica únicamente el nombre visible del recurso.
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
}