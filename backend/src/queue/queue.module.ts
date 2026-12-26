import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { SQSClient } from '@aws-sdk/client-sqs';
import { createSqsClient } from '../config/aws.config';
import { QueueService } from './queue.service';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: SQSClient,
      useFactory: createSqsClient,
      inject: [ConfigService],
    },
    QueueService,
  ],
  exports: [QueueService],
})
export class QueueModule {}