import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Resource } from '../resources/resource.entity';
import { QueueModule } from '../queue/queue.module';
import { Upload } from './upload.entity';
import { UploadContentService } from './upload-content.service';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';

@Module({
  // Registra los repositorios que utilizará la gestión de cargas.
  imports: [
    TypeOrmModule.forFeature([Upload, Resource]),
    AuthModule,
    QueueModule,
  ],
  controllers: [UploadsController],
  providers: [UploadsService, UploadContentService],
  exports: [UploadsService],
})
export class UploadsModule {}