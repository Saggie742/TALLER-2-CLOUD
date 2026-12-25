import { Module } from '@nestjs/common';
import type { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import cookieParser from 'cookie-parser';
import { authJwtConfig } from '../config/auth.config';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

@Module({
  imports: [UsersModule, JwtModule.registerAsync(authJwtConfig)],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard],

  // Expone el guard y sus dependencias para proteger rutas de otros módulos.
  exports: [JwtAuthGuard, JwtModule, UsersModule],
})
export class AuthModule implements NestModule {
  /** Lee la cabecera Cookie antes de que los guards procesen las peticiones. */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(cookieParser()).forRoutes('{*path}');
  }
}