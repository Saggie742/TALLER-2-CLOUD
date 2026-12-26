import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  RequestTimeoutException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { PassThrough, Transform } from 'node:stream';
import type { TransformCallback } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { QueueService } from '../queue/queue.service';
import { Upload, UploadStatus } from './upload.entity';
import { UploadsService } from './uploads.service';
import type { UploadResponse } from './uploads.service';

const LEASE_SECONDS = 30;
const PROGRESS_INTERVAL_MS = 1_000;
const IDLE_TIMEOUT_MS = 30_000;

@Injectable()
export class UploadContentService implements OnModuleInit {
  private readonly logger = new Logger(UploadContentService.name);
  private readonly incomingDirectory: string;

  constructor(
    @InjectRepository(Upload)
    private readonly uploadsRepository: Repository<Upload>,
    private readonly uploadsService: UploadsService,
    private readonly queueService: QueueService,
    config: ConfigService,
  ) {
    this.incomingDirectory = join(
      resolve(config.getOrThrow<string>('STORAGE_DIRECTORY')),
      'incoming',
    );
  }

  /** Prepara el directorio compartido con el proceso worker. */
  async onModuleInit(): Promise<void> {
    await mkdir(this.incomingDirectory, { recursive: true });
  }

  /** Recibe una carga propia y la deja pendiente de procesamiento. */
  async receive(
    ownerId: string,
    uploadId: string,
    request: AuthenticatedRequest,
  ): Promise<UploadResponse> {
    const upload = await this.uploadsService.findOne(ownerId, uploadId);

    if (upload.status !== UploadStatus.RECEIVING) {
      throw new ConflictException('Esta carga ya no admite contenido');
    }
    if (
      !request.is('application/octet-stream') ||
      ![undefined, 'identity'].includes(request.headers['content-encoding'])
    ) {
      throw new UnsupportedMediaTypeException(
        'Envía el contenido como application/octet-stream, sin compresión',
      );
    }
    const contentLength = request.headers['content-length'];
    if (
      contentLength !== undefined &&
      Number(contentLength) !== upload.sizeBytes
    ) {
      throw new BadRequestException('El tamaño no coincide con sizeBytes');
    }

    const token = randomUUID();
    await this.claim(upload.id, token);
    const temporaryPath = join(
      this.incomingDirectory,
      `${upload.id}.${token}.part`,
    );
    const finalPath = join(this.incomingDirectory, upload.id);
    const progress = { received: 0 };

    try {
      await this.writeContent(request, upload, token, temporaryPath, progress);
      await this.finish(
        upload.id,
        token,
        temporaryPath,
        finalPath,
        progress.received,
      );
    } catch (error: unknown) {
      await this.fail(upload.id, token, progress.received).catch(() => {
        this.logger.error(
          `No se pudo registrar el fallo de la carga ${upload.id}`,
        );
      });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new InternalServerErrorException(
        'No fue posible recibir el archivo',
      );
    } finally {
      await rm(temporaryPath, { force: true }).catch(() => {
        this.logger.warn(
          `No se pudo eliminar el temporal de la carga ${upload.id}`,
        );
      });
    }

    await this.publish(upload.id);
    return this.uploadsService.findOne(ownerId, upload.id);
  }

  /** Reserva la carga de forma atómica; una reserva vencida puede recuperarse. */
  private async claim(uploadId: string, token: string): Promise<void> {
    const result = await this.uploadsRepository
      .createQueryBuilder()
      .update(Upload)
      .set({
        leaseToken: token,
        leaseExpiresAt: () =>
          `CURRENT_TIMESTAMP + INTERVAL '${LEASE_SECONDS} seconds'`,
        receivedBytes: 0,
        errorMessage: null,
      })
      .where('id = :uploadId AND status = :status', {
        uploadId,
        status: UploadStatus.RECEIVING,
      })
      .andWhere('(lease_token IS NULL OR lease_expires_at < CURRENT_TIMESTAMP)')
      .execute();

    if (result.affected !== 1) {
      throw new ConflictException('Otra petición está recibiendo esta carga');
    }
  }

  /** Escribe mediante streams y renueva el progreso mientras llegan los bytes. */
  private async writeContent(
    request: AuthenticatedRequest,
    upload: UploadResponse,
    token: string,
    temporaryPath: string,
    progress: { received: number },
  ): Promise<void> {
    const control = new AbortController();
    // Este intermediario permite devolver un error HTTP sin destruir la petición.
    const input = new PassThrough();
    const abort = () =>
      control.abort(new BadRequestException('La transferencia se interrumpió'));
    const idle = () =>
      control.abort(
        new RequestTimeoutException('La transferencia dejó de enviar datos'),
      );
    const idleTimer = setTimeout(idle, IDLE_TIMEOUT_MS);
    let renewal = Promise.resolve();
    let renewing = false;

    const heartbeat = setInterval(() => {
      if (renewing) return;
      renewing = true;
      renewal = this.uploadsRepository
        .createQueryBuilder()
        .update(Upload)
        .set({
          receivedBytes: progress.received,
          leaseExpiresAt: () =>
            `CURRENT_TIMESTAMP + INTERVAL '${LEASE_SECONDS} seconds'`,
        })
        .where('id = :id AND lease_token = :token AND status = :status', {
          id: upload.id,
          token,
          status: UploadStatus.RECEIVING,
        })
        .execute()
        .then((result) => {
          if (result.affected !== 1) {
            throw new ConflictException('La carga dejó de estar disponible');
          }
        })
        .catch((error: unknown) => control.abort(error))
        .finally(() => {
          renewing = false;
        });
    }, PROGRESS_INTERVAL_MS);

    const meter = new Transform({
      transform(
        chunk: Buffer,
        _encoding: BufferEncoding,
        callback: TransformCallback,
      ) {
        idleTimer.refresh();
        if (chunk.length > upload.sizeBytes - progress.received) {
          callback(new BadRequestException('El contenido supera sizeBytes'));
          return;
        }
        progress.received += chunk.length;
        callback(null, chunk);
      },
    });

    request.once('aborted', abort);
    request.once('error', abort);
    if (request.aborted) abort();

    try {
      const writing = pipeline(
        input,
        meter,
        createWriteStream(temporaryPath, { flags: 'wx', flush: true }),
        { signal: control.signal },
      );
      request.pipe(input);
      await writing;
      if (progress.received !== upload.sizeBytes) {
        throw new BadRequestException(
          'El contenido recibido no coincide con sizeBytes',
        );
      }
    } catch (error: unknown) {
      if (control.signal.aborted) throw control.signal.reason;
      throw error;
    } finally {
      clearTimeout(idleTimer);
      clearInterval(heartbeat);
      await renewal;
      request.unpipe(input);
      request.off('aborted', abort);
      request.off('error', abort);
      if (!request.destroyed) request.resume();
    }
    control.signal.throwIfAborted();
  }

  /** Confirma el archivo completo antes de habilitar su procesamiento. */
  private async finish(
    uploadId: string,
    token: string,
    temporaryPath: string,
    finalPath: string,
    receivedBytes: number,
  ): Promise<void> {
    await this.uploadsRepository.manager.transaction(async (manager) => {
      const uploads = manager.getRepository(Upload);
      const reserved = await uploads.findOne({
        where: {
          id: uploadId,
          leaseToken: token,
          status: UploadStatus.RECEIVING,
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!reserved)
        throw new ConflictException(
          'La reserva de la carga ya no está disponible',
        );

      await rename(temporaryPath, finalPath);
      await uploads.update(uploadId, {
        status: UploadStatus.PENDING,
        receivedBytes,
        leaseToken: null,
        leaseExpiresAt: null,
      });
    });
  }

  /** Un fallo solo modifica la reserva que pertenece a esta petición. */
  private async fail(
    uploadId: string,
    token: string,
    receivedBytes: number,
  ): Promise<void> {
    const result = await this.uploadsRepository.update(
      { id: uploadId, leaseToken: token, status: UploadStatus.RECEIVING },
      {
        status: UploadStatus.FAILED,
        receivedBytes,
        errorMessage: 'La transferencia no pudo completarse',
        finishedAt: new Date(),
        leaseToken: null,
        leaseExpiresAt: null,
      },
    );
    if (result.affected !== 1) {
      // La escritura ya terminó; libera una cancelación sin convertirla en fallo.
      await this.uploadsRepository.update(
        { id: uploadId, leaseToken: token, status: UploadStatus.CANCELLED },
        { leaseToken: null, leaseExpiresAt: null },
      );
    }
  }

  /** Si SQS falla, el archivo y el trabajo pendiente permanecen guardados. */
  private async publish(uploadId: string): Promise<void> {
    try {
      await this.queueService.publishUpload(
        uploadId,
        AbortSignal.timeout(5_000),
      );
      await this.uploadsRepository.update(
        { id: uploadId, status: UploadStatus.PENDING },
        { lastQueuedAt: new Date() },
      );
    } catch {
      this.logger.warn(
        `La carga ${uploadId} sigue pendiente de confirmar su publicación en SQS`,
      );
    }
  }
}