import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';
import { UsersService } from './users.service';

@Module({
  imports: [TypeOrmModule.forFeature([User])],
  providers: [UsersService],

  // Permite que otros módulos utilicen el servicio de usuarios.
  exports: [UsersService],
})
export class UsersModule {}