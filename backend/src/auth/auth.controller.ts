import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import { AUTH_SESSION_SECONDS } from '../config/auth.config';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { AUTH_COOKIE_NAME, JwtAuthGuard } from './jwt-auth.guard';
import type { AuthenticatedRequest } from './jwt-auth.guard';
import type { PublicUser } from '../users/users.service';

@Controller('api/auth')
// Valida el DTO y rechaza propiedades que no estén declaradas en él.
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  /** GET /api/auth/me: devuelve la cuenta validada por el guard. */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'no-store')
  me(@Req() request: AuthenticatedRequest): PublicUser {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return request.user;
  }

  /** POST /api/auth/login: crea la cookie y devuelve los datos públicos. */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PublicUser> {
    const { user, token } = await this.authService.login(
      dto.username,
      dto.password,
    );

    response.cookie(AUTH_COOKIE_NAME, token, {
      ...this.getCookieOptions(),
      maxAge: AUTH_SESSION_SECONDS * 1000,
    });

    return user;
  }

  /** POST /api/auth/logout: elimina la cookie, incluso si el token ya venció. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  logout(@Res({ passthrough: true }) response: Response): void {
    response.clearCookie(AUTH_COOKIE_NAME, this.getCookieOptions());
  }

  /** POST /api/auth/register: crea la cuenta y devuelve sus datos públicos. */
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<PublicUser> {
    return this.authService.register(dto.username, dto.password);
  }

  /** Mantiene los mismos atributos al crear y eliminar la cookie. */
  private getCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: '/api',
    };
  }
}