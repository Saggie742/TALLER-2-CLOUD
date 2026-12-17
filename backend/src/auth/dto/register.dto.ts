import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

/** Datos que recibirá el controller para registrar un usuario. */
export class RegisterDto {
  // Normaliza el texto; otros tipos quedan para que IsString los rechace.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({
    message: 'El nombre de usuario debe ser texto',
  })
  @Length(1, 50, {
    message: 'El nombre de usuario debe tener entre 1 y 50 caracteres',
  })
  username!: string;

  // Conserva la contraseña exactamente como se recibió.
  // AuthService se encargará de calcular su hash antes de guardarla.
  @IsString({
    message: 'La contraseña debe ser texto',
  })
  @Length(15, 128, {
    message: 'La contraseña debe tener entre 15 y 128 caracteres',
  })
  password!: string;
}