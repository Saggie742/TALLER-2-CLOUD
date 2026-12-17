import {
  Body,
  Controller,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import type { PublicUser } from '../users/users.service';

@Controller('api/auth')
@UsePipes(
  new ValidationPipe({
    // Convierte el JSON al DTO y aplica sus transformaciones.
    transform: true,

    // Utiliza los campos definidos con reglas de validación.
    whitelist: true,

    // Rechaza propiedades adicionales enviadas por el cliente.
    forbidNonWhitelisted: true,
  }),
)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** POST /api/auth/register: crea la cuenta y devuelve sus datos públicos. */
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<PublicUser> {
    return this.authService.register(dto.username, dto.password);
  }
}