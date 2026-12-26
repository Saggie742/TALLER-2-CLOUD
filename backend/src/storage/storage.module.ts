import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';
import { createS3Client } from '../config/aws.config';
import { StorageService } from './storage.service';
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: S3Client,
      useFactory: createS3Client,
      inject: [ConfigService],
    },
    StorageService,
  ],
  exports: [StorageService],
})
export class StorageModule {}