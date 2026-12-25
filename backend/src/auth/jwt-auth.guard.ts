import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { UsersService } from '../users/users.service';
import type { PublicUser } from '../users/users.service';

// Nombre compartido por la lectura, creación y eliminación de la cookie.
export const AUTH_COOKIE_NAME = 'clondrive_session';

/** Petición HTTP que puede contener una cuenta autenticada por el guard. */
export interface AuthenticatedRequest extends Request {
  cookies: Record<string, unknown>;
  user?: PublicUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
  ) {}

  /** Verifica el token y adjunta la cuenta a la petición antes del controller. */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = request.cookies?.[AUTH_COOKIE_NAME];

    if (typeof token !== 'string' || token.length === 0) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    let payload: unknown;

    try {
      // JwtService comprueba la firma, el algoritmo permitido y el vencimiento.
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Sesión inválida o vencida');
    }

    // Comprueba la identidad y exige que el token tenga fecha de vencimiento.
    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('sub' in payload) ||
      typeof payload.sub !== 'string' ||
      !isUUID(payload.sub) ||
      !('exp' in payload) ||
      typeof payload.exp !== 'number'
    ) {
      throw new UnauthorizedException('Sesión inválida o vencida');
    }

    // Consulta fuera del try para conservar los errores propios de la BD.
    const user = await this.usersService.findPublicById(payload.sub);

    if (!user) {
      throw new UnauthorizedException('La cuenta de la sesión ya no existe');
    }

    request.user = user;
    return true;
  }
}