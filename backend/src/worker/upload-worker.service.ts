import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import type { Message } from '@aws-sdk/client-sqs';
import { isUUID } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { mkdir, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { Repository } from 'typeorm';
import {
  QueueService,
  UPLOAD_VISIBILITY_SECONDS,
} from '../queue/queue.service';
import { StorageService } from '../storage/storage.service';
import { Upload, UploadStatus } from '../uploads/upload.entity';

const MAX_ATTEMPTS = 3;
const HEARTBEAT_MS = 10_000;
const RECOVERY_MS = 30_000;
const RETRY_SECONDS = 5;

@Injectable()
export class UploadWorkerService {
  private readonly logger = new Logger(UploadWorkerService.name);
  private readonly shutdown = new AbortController();
  private readonly incomingDirectory: string;
  private running?: Promise<void>;

  constructor(
    @InjectRepository(Upload)
    private readonly uploadsRepository: Repository<Upload>,
    private readonly storageService: StorageService,
    private readonly queueService: QueueService,
    config: ConfigService,
  ) {
    this.incomingDirectory = join(
      resolve(config.getOrThrow<string>('STORAGE_DIRECTORY')),
      'incoming',
    );
  }

  /** Mantiene un único ciclo de trabajo dentro de este proceso. */
  start(): Promise<void> {
    this.running ??= this.run();
    return this.running;
  }

  /** Interrumpe la espera o el envío actual para poder cerrar las conexiones. */
  stop(): void {
    this.shutdown.abort();
  }

  /** Alterna la recuperación desde PostgreSQL con la lectura de SQS. */
  private async run(): Promise<void> {
    await mkdir(this.incomingDirectory, { recursive: true });
    this.logger.log('Worker de cargas iniciado');

    let nextRecovery = 0;

    while (!this.shutdown.signal.aborted) {
      try {
        if (Date.now() >= nextRecovery) {
          await this.recover();
          nextRecovery = Date.now() + RECOVERY_MS;
        }

        const messages = await this.queueService.receiveMessages(
          this.shutdown.signal,
        );

        for (const message of messages) {
          if (this.shutdown.signal.aborted) break;
          await this.process(message);
        }
      } catch {
        if (this.shutdown.signal.aborted) break;

        this.logger.warn('No se pudo completar el ciclo; se reintentará');

        await delay(2_000, undefined, {
          signal: this.shutdown.signal,
        }).catch(() => undefined);
      }
    }

    this.logger.log('Worker de cargas detenido');
  }

  /** Recupera trabajos perdidos en la cola y cierra intentos que quedaron vencidos. */
  private async recover(): Promise<void> {
    await this.uploadsRepository
      .createQueryBuilder()
      .update(Upload)
      .set({
        status: UploadStatus.FAILED,
        errorMessage: 'La recepción se interrumpió antes de finalizar',
        finishedAt: () => 'CURRENT_TIMESTAMP',
        leaseToken: null,
        leaseExpiresAt: null,
      })
      .where("status = 'receiving' AND lease_expires_at < CURRENT_TIMESTAMP")
      .execute();

    await this.uploadsRepository
      .createQueryBuilder()
      .update(Upload)
      .set({
        status: UploadStatus.FAILED,
        errorMessage: 'Se alcanzó el máximo de intentos de procesamiento',
        finishedAt: () => 'CURRENT_TIMESTAMP',
        leaseToken: null,
        leaseExpiresAt: null,
      })
      .where(
        "(status = 'pending' OR (status = 'processing' AND lease_expires_at < CURRENT_TIMESTAMP)) AND attempts >= :maximum",
        {
          maximum: MAX_ATTEMPTS,
        },
      )
      .execute();

    const pending = await this.uploadsRepository
      .createQueryBuilder('upload')
      .where(
        "(upload.status = 'pending' OR (upload.status = 'processing' AND upload.leaseExpiresAt < CURRENT_TIMESTAMP))",
      )
      .andWhere('upload.attempts < :maximum', { maximum: MAX_ATTEMPTS })
      .andWhere(
        "(upload.lastQueuedAt IS NULL OR upload.lastQueuedAt < CURRENT_TIMESTAMP - INTERVAL '30 seconds')",
      )
      .orderBy('upload.lastQueuedAt', 'ASC', 'NULLS FIRST')
      .take(20)
      .getMany();

    for (const upload of pending) {
      if (this.shutdown.signal.aborted) return;

      try {
        await this.queueService.publishUpload(
          upload.id,
          AbortSignal.any([
            this.shutdown.signal,
            AbortSignal.timeout(5_000),
          ]),
        );

        await this.uploadsRepository.update(upload.id, {
          lastQueuedAt: new Date(),
        });
      } catch {
        this.logger.warn(
          'La recuperación de mensajes se reintentará en el siguiente ciclo',
        );
        return;
      }
    }
  }

  /** Cada mensaje se confirma únicamente después de guardar un resultado duradero. */
  private async process(message: Message): Promise<void> {
    if (!message.ReceiptHandle) return;

    const receipt = message.ReceiptHandle;
    const uploadId = this.readUploadId(message.Body);

    if (!uploadId) {
      this.logger.warn('Se descartó un mensaje con formato inválido');
      await this.acknowledge(receipt);
      return;
    }

    const token = randomUUID();

    const claimed = await this.uploadsRepository
      .createQueryBuilder()
      .update(Upload)
      .set({
        status: UploadStatus.PROCESSING,
        leaseToken: token,
        leaseExpiresAt: () =>
          `CURRENT_TIMESTAMP + INTERVAL '${UPLOAD_VISIBILITY_SECONDS} seconds'`,
        attempts: () => 'attempts + 1',
        errorMessage: null,
      })
      .where('id = :id AND attempts < :maximum', {
        id: uploadId,
        maximum: MAX_ATTEMPTS,
      })
      .andWhere(
        "(status = 'pending' OR (status = 'processing' AND lease_expires_at < CURRENT_TIMESTAMP))",
      )
      .execute();

    if (claimed.affected !== 1) {
      const existing = await this.uploadsRepository.findOneBy({
        id: uploadId,
      });

      if (
        !existing ||
        [
          UploadStatus.COMPLETED,
          UploadStatus.FAILED,
          UploadStatus.CANCELLED,
        ].includes(existing.status)
      ) {
        await this.acknowledge(receipt);
      }

      return;
    }

    const upload = await this.uploadsRepository.findOne({
      where: { id: uploadId, leaseToken: token },
      relations: { resource: true },
    });

    if (!upload) return;

    const source = join(this.incomingDirectory, upload.id);

    try {
      const info = await stat(source);

      if (!info.isFile() || info.size !== upload.sizeBytes) {
        throw new Error(
          'El archivo recibido no coincide con el tamaño registrado',
        );
      }

      await this.sendToStorage(upload, token, receipt, source);

      const finished = await this.uploadsRepository.update(
        {
          id: upload.id,
          leaseToken: token,
          status: UploadStatus.PROCESSING,
        },
        {
          status: UploadStatus.COMPLETED,
          finishedAt: new Date(),
          leaseToken: null,
          leaseExpiresAt: null,
          errorMessage: null,
        },
      );

      if (finished.affected !== 1) {
        await this.releaseCancelled(upload.id, token);
        return;
      }
    } catch (error: unknown) {
      this.logger.warn(
        `Intento ${upload.attempts} de la carga ${upload.id}: ${
          error instanceof Error ? error.message : 'Error desconocido'
        }`,
      );

      await this.retryOrFail(upload, token, receipt);
      return;
    }

    await rm(source, { force: true }).catch(() => {
      this.logger.warn(
        `No se pudo eliminar la entrada de la carga ${upload.id}`,
      );
    });

    this.logger.log(`Carga ${upload.id} completada`);
    await this.acknowledge(receipt);
  }

  /** Renueva la reserva y la invisibilidad del mensaje mientras S3 recibe el archivo. */
  private async sendToStorage(
    upload: Upload,
    token: string,
    receipt: string,
    source: string,
  ): Promise<void> {
    const control = new AbortController();
    const signal = AbortSignal.any([
      this.shutdown.signal,
      control.signal,
    ]);

    let renewal = Promise.resolve();
    let renewing = false;

    const heartbeat = setInterval(() => {
      if (renewing) return;

      renewing = true;

      renewal = this.uploadsRepository
        .createQueryBuilder()
        .update(Upload)
        .set({
          leaseExpiresAt: () =>
            `CURRENT_TIMESTAMP + INTERVAL '${UPLOAD_VISIBILITY_SECONDS} seconds'`,
        })
        .where(
          'id = :id AND lease_token = :token AND status = :status',
          {
            id: upload.id,
            token,
            status: UploadStatus.PROCESSING,
          },
        )
        .execute()
        .then(async (result) => {
          if (result.affected !== 1) {
            throw new Error('La reserva dejó de estar disponible');
          }

          await this.queueService.extendVisibility(
            receipt,
            UPLOAD_VISIBILITY_SECONDS,
            signal,
          );
        })
        .catch((error: unknown) => control.abort(error))
        .finally(() => {
          renewing = false;
        });
    }, HEARTBEAT_MS);

    try {
      await this.storageService.uploadFile(
        upload.resource.ownerId,
        upload.resourceId,
        source,
        upload.contentType,
        signal,
      );
    } finally {
      clearInterval(heartbeat);
      await renewal;
    }

    signal.throwIfAborted();
  }

  /** Devuelve el trabajo a pending o lo cierra después del tercer fallo. */
  private async retryOrFail(
    upload: Upload,
    token: string,
    receipt: string,
  ): Promise<void> {
    const stopping = this.shutdown.signal.aborted;
    const terminal = !stopping && upload.attempts >= MAX_ATTEMPTS;

    const result = await this.uploadsRepository.update(
      {
        id: upload.id,
        leaseToken: token,
        status: UploadStatus.PROCESSING,
      },
      {
        status: terminal ? UploadStatus.FAILED : UploadStatus.PENDING,
        attempts: stopping ? upload.attempts - 1 : upload.attempts,
        errorMessage: stopping
          ? null
          : 'No fue posible completar el envío a S3',
        finishedAt: terminal ? new Date() : null,
        leaseToken: null,
        leaseExpiresAt: null,
        lastQueuedAt: new Date(),
      },
    );

    if (result.affected !== 1) {
      await this.releaseCancelled(upload.id, token);
      return;
    }

    if (terminal) {
      this.logger.warn(
        `La carga ${upload.id} falló después de ${MAX_ATTEMPTS} intentos`,
      );

      await this.acknowledge(receipt);
    } else {
      await this.queueService.extendVisibility(
        receipt,
        stopping ? 0 : RETRY_SECONDS,
        AbortSignal.timeout(5_000),
      );
    }
  }

  /** Una cancelación conserva su estado cuando el proceso libera la reserva. */
  private async releaseCancelled(
    uploadId: string,
    token: string,
  ): Promise<void> {
    await this.uploadsRepository.update(
      {
        id: uploadId,
        leaseToken: token,
        status: UploadStatus.CANCELLED,
      },
      {
        leaseToken: null,
        leaseExpiresAt: null,
      },
    );
  }

  private async acknowledge(receipt: string): Promise<void> {
    await this.queueService.deleteMessage(
      receipt,
      AbortSignal.timeout(5_000),
    );
  }

  /** Valida el contenido antes de usar el identificador en consultas o rutas. */
  private readUploadId(body: string | undefined): string | undefined {
    try {
      const parsed: unknown = JSON.parse(body ?? '');

      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        'uploadId' in parsed &&
        typeof parsed.uploadId === 'string' &&
        isUUID(parsed.uploadId, '4')
      ) {
        return parsed.uploadId.toLowerCase();
      }
    } catch {
      return undefined;
    }

    return undefined;
  }
}