import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { UsersService } from '../users/users.service';
import type { PublicUser } from '../users/users.service';

// Resultado interno: el controller usa el token para crear la cookie.
export type LoginResult = {
  user: PublicUser;
  token: string;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  /** Verifica las credenciales y emite el token de la sesión. */
  async login(username: string, password: string): Promise<LoginResult> {
    const user = await this.authenticate(username, password);

    // sub identifica la cuenta. La firma y el vencimiento vienen de auth.config.
    const token = await this.jwtService.signAsync({ sub: user.id });

    return { user, token };
  }

  // Calcula el hash y delega la creación de la cuenta al servicio de usuarios.
  async register(username: string, password: string): Promise<PublicUser> {
    const passwordHash = await this.hashPassword(password);
    return this.usersService.create(username, passwordHash);
  }

  /** Comprueba las credenciales y devuelve los datos públicos de la cuenta. */
  async authenticate(username: string, password: string): Promise<PublicUser> {
    const user = await this.usersService.findForAuthentication(username);
    let passwordMatches = false;

    if (user) {
      passwordMatches = await this.verifyPassword(password, user.passwordHash);
    } else {
      // Conserva el coste del cálculo cuando la cuenta no existe.
      await this.hashPassword(password);
    }

    // Utiliza el mismo mensaje para usuario inexistente y contraseña incorrecta.
    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }

    return {
      id: user.id,
      username: user.username,
      createdAt: user.createdAt,
    };
  }

  /** Genera un salt aleatorio y construye el valor que guardaremos en la BD. */
  private async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const key = await this.deriveKey(password, salt);

    // Conserva el formato que ya utilizan las cuentas registradas.
    return ['scrypt-v1', salt, key.toString('hex')].join('$');
  }

  /** Recalcula el hash con el salt guardado y compara ambos resultados. */
  private async verifyPassword(
    password: string,
    storedHash: string,
  ): Promise<boolean> {
    // Comprueba versión y longitudes antes de convertir el hash a bytes.
    const match = /^scrypt-v1\$([0-9a-f]{32})\$([0-9a-f]{128})$/.exec(
      storedHash,
    );

    if (!match) {
      return false;
    }

    const [, salt, hashHex] = match;
    const expectedKey = Buffer.from(hashHex, 'hex');
    const actualKey = await this.deriveKey(password, salt);

    // Compara claves del mismo tamaño sin detenerse en el primer byte distinto.
    return timingSafeEqual(actualKey, expectedKey);
  }

  /** Centraliza el cálculo para usar los mismos parámetros al crear y verificar. */
  private deriveKey(password: string, salt: string): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      scrypt(
        password,
        salt,
        64,
        { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
        (error, key) => {
          if (error) {
            reject(error);
            return;
          }

          resolve(key);
        },
      );
    });
  }
}