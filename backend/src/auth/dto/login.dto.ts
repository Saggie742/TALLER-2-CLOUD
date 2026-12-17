import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

/** Datos que recibirá el endpoint de inicio de sesión. */
export class LoginDto {
  // Aplica la misma normalización del nombre que utilizamos en el registro.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: 'El nombre de usuario debe ser texto' })
  @Length(1, 50, {
    message: 'El nombre de usuario debe tener entre 1 y 50 caracteres',
  })
  username!: string;

  // Comprueba que se envíe una contraseña; AuthService verificará si coincide.
  @IsString({ message: 'La contraseña debe ser texto' })
  @Length(1, 128, {
    message: 'La contraseña debe tener entre 1 y 128 caracteres',
  })
  password!: string;
}