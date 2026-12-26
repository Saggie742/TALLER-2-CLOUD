import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { PermissionsModule } from '../permissions/permissions.module';
import { StorageModule } from '../storage/storage.module';
import { Upload } from '../uploads/upload.entity';
import { Resource } from './resource.entity';
import { ResourcesController } from './resources.controller';
import { ResourcesService } from './resources.service';

@Module({
  // AuthModule permite reutilizar la protección de sesión en estas rutas.
  imports: [
    TypeOrmModule.forFeature([Resource, Upload]),
    AuthModule,
    StorageModule,
    PermissionsModule,
  ],
  controllers: [ResourcesController],
  providers: [ResourcesService],
})
export class ResourcesModule {}