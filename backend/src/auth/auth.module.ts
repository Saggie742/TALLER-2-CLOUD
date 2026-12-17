import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  // Permite utilizar UsersService.
  imports: [UsersModule],

  // Habilita las rutas declaradas en AuthController.
  controllers: [AuthController],

  // Permite inyectar AuthService en el controller.
  providers: [AuthService],
})
export class AuthModule {}