import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseConfig } from '../config/database.config';
import { environmentConfig } from '../config/environment.config';
import { QueueModule } from '../queue/queue.module';
import { Resource } from '../resources/resource.entity';
import { StorageModule } from '../storage/storage.module';
import { Upload } from '../uploads/upload.entity';
import { User } from '../users/user.entity';
import { UploadWorkerService } from './upload-worker.service';
import { ResourceCleanupService } from './resource-cleanup.service';

@Module({
  imports: [
    ConfigModule.forRoot(environmentConfig),
    TypeOrmModule.forRootAsync(databaseConfig),
    // Las tres entidades son necesarias para resolver sus relaciones.
    TypeOrmModule.forFeature([User, Resource, Upload]),
    QueueModule,
    StorageModule,
  ],
  providers: [UploadWorkerService, ResourceCleanupService],
})
export class WorkerModule {}