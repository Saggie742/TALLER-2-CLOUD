import { ConfigService } from '@nestjs/config';
import type { JwtModuleAsyncOptions, JwtModuleOptions } from '@nestjs/jwt';

// Duración compartida por el token y la cookie de sesión: una hora.
export const AUTH_SESSION_SECONDS = 60 * 60;

/** Configura la firma y la verificación de los tokens de autenticación. */
export const authJwtConfig: JwtModuleAsyncOptions = {
  inject: [ConfigService],
  useFactory: (config: ConfigService): JwtModuleOptions => {
    // La clave se obtiene del entorno privado cargado por ConfigModule.
    const secret = config.getOrThrow<string>('AUTH_JWT_SECRET');

    if (secret.length < 64) {
      throw new Error('AUTH_JWT_SECRET debe tener al menos 64 caracteres');
    }

    return {
      secret,
      signOptions: {
        algorithm: 'HS256',
        expiresIn: AUTH_SESSION_SECONDS,
      },
      verifyOptions: {
        algorithms: ['HS256'],
      },
    };
  },
};