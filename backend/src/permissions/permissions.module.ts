import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Resource } from '../resources/resource.entity';
import { User } from '../users/user.entity';
import { Permission } from './permission.entity';
import { PermissionsController } from './permissions.controller';
import { PermissionsService } from './permissions.service';

@Module({
  // Registra la entidad de permisos en la conexión utilizada por Nest.
  imports: [
    TypeOrmModule.forFeature([Permission, Resource, User]),
    AuthModule,
  ],
  controllers: [PermissionsController],
  providers: [PermissionsService],
  exports: [PermissionsService],
})
export class PermissionsModule {}