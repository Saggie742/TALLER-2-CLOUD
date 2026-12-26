import { BadRequestException, Injectable } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  GetQueueUrlCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import type { Message } from '@aws-sdk/client-sqs';
import { isUUID } from 'class-validator';

// El worker renovará este plazo mientras continúe procesando el mensaje.
export const UPLOAD_VISIBILITY_SECONDS = 60;

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly queueName: string;
  private queueUrl?: string;

  constructor(
    private readonly sqs: SQSClient,
    config: ConfigService,
  ) {
    this.queueName = config.getOrThrow<string>('SQS_QUEUE_NAME');
  }

  onModuleDestroy(): void {
    this.sqs.destroy();
  }

  /** Publica únicamente el identificador; los datos de la carga están en PostgreSQL. */
  async publishUpload(uploadId: string, signal?: AbortSignal): Promise<void> {
    if (!isUUID(uploadId, '4')) {
      throw new BadRequestException('Identificador de carga inválido');
    }

    await this.sqs.send(
      new SendMessageCommand({
        QueueUrl: await this.getQueueUrl(signal),
        MessageBody: JSON.stringify({ uploadId }),
      }),
      { abortSignal: signal },
    );
  }

  /** Espera mensajes sin consultar continuamente; recibir no elimina el mensaje. */
  async receiveMessages(signal?: AbortSignal): Promise<Message[]> {
    const response = await this.sqs.send(
      new ReceiveMessageCommand({
        QueueUrl: await this.getQueueUrl(signal),
        MaxNumberOfMessages: 1,
        WaitTimeSeconds: 20,
        VisibilityTimeout: UPLOAD_VISIBILITY_SECONDS,
      }),
      { abortSignal: signal },
    );

    return response.Messages ?? [];
  }

  /** Elimina el mensaje usando el comprobante de su recepción actual. */
  async deleteMessage(
    receiptHandle: string,
    signal?: AbortSignal,
  ): Promise<void> {
    await this.sqs.send(
      new DeleteMessageCommand({
        QueueUrl: await this.getQueueUrl(signal),
        ReceiptHandle: receiptHandle,
      }),
      { abortSignal: signal },
    );
  }

  /** Amplía el tiempo de procesamiento antes de que el mensaje vuelva a estar disponible. */
  async extendVisibility(
    receiptHandle: string,
    seconds = UPLOAD_VISIBILITY_SECONDS,
    signal?: AbortSignal,
  ): Promise<void> {
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 43_200) {
      throw new BadRequestException(
        'El plazo debe estar entre 0 y 43200 segundos',
      );
    }

    await this.sqs.send(
      new ChangeMessageVisibilityCommand({
        QueueUrl: await this.getQueueUrl(signal),
        ReceiptHandle: receiptHandle,
        VisibilityTimeout: seconds,
      }),
      { abortSignal: signal },
    );
  }

  /** Consulta y conserva la dirección devuelta por SQS para la cola configurada. */
  private async getQueueUrl(signal?: AbortSignal): Promise<string> {
    if (!this.queueUrl) {
      const response = await this.sqs.send(
        new GetQueueUrlCommand({ QueueName: this.queueName }),
        { abortSignal: signal },
      );

      if (!response.QueueUrl) {
        throw new Error('SQS no devolvió la dirección de la cola');
      }

      this.queueUrl = response.QueueUrl;
    }

    return this.queueUrl;
  }
}