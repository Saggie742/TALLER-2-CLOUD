import type { ConfigService } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';
import { SQSClient } from '@aws-sdk/client-sqs';

/** Lee la conexión compartida por los clientes AWS del backend y el worker. */
function getAwsConnection(config: ConfigService) {
  return {
    region: config.getOrThrow<string>('AWS_REGION'),
    endpoint: config.getOrThrow<string>('AWS_ENDPOINT_URL'),
    credentials: {
      accessKeyId: config.getOrThrow<string>('AWS_ACCESS_KEY_ID'),
      secretAccessKey: config.getOrThrow<string>('AWS_SECRET_ACCESS_KEY'),
    },
  };
}

/** Crea el cliente que permitirá guardar y recuperar archivos en S3. */
export function createS3Client(config: ConfigService): S3Client {
  return new S3Client({
    ...getAwsConnection(config),

    // Envía el bucket en la ruta, sin necesitar un dominio por cada bucket.
    forcePathStyle: true,

    // Evita comprobaciones opcionales añadidas por SDK recientes que pueden
    // resultar incompatibles con la versión 3.8.1 del emulador.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

/** Crea el cliente que permitirá enviar y recibir trabajos mediante SQS. */
export function createSqsClient(config: ConfigService): SQSClient {
  return new SQSClient(getAwsConnection(config));
}