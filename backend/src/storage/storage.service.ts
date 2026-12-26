import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { isUUID } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';

@Injectable()
export class StorageService implements OnModuleInit, OnModuleDestroy {
  private readonly bucket: string;
  private readonly objectsDirectory: string;

  constructor(
    private readonly s3: S3Client,
    config: ConfigService,
  ) {
    this.bucket = config.getOrThrow<string>('S3_BUCKET');
    this.objectsDirectory = join(
      resolve(config.getOrThrow<string>('STORAGE_DIRECTORY')),
      'objects',
    );
  }

  /** Prepara el directorio que conservará las copias locales. */
  async onModuleInit(): Promise<void> {
    await mkdir(this.objectsDirectory, { recursive: true });
  }

  /** Cierra las conexiones del cliente cuando Nest destruye el módulo. */
  onModuleDestroy(): void {
    this.s3.destroy();
  }

  /** Conserva una copia completa y después envía el archivo a S3. */
  async uploadFile(
    ownerId: string,
    resourceId: string,
    sourcePath: string,
    contentType = 'application/octet-stream',
    signal?: AbortSignal,
  ): Promise<void> {
    const location = this.getObjectLocation(ownerId, resourceId);
    await mkdir(dirname(location.backupPath), { recursive: true });

    // Copia a un temporal y renombra al terminar para evitar respaldos parciales.
    const temporaryPath = `${location.backupPath}.${randomUUID()}.tmp`;
    try {
      await copyFile(sourcePath, temporaryPath, constants.COPYFILE_EXCL);
      signal?.throwIfAborted();
      await rename(temporaryPath, location.backupPath);
    } finally {
      await rm(temporaryPath, { force: true });
    }

    // Si S3 falla, el respaldo permanece disponible para el siguiente intento.
    await this.uploadBackup(location, contentType, signal);
  }

  /** Lee desde S3; si falta el objeto, lo repone desde el respaldo y reintenta. */
  async getFile(
    ownerId: string,
    resourceId: string,
    contentType = 'application/octet-stream',
  ): Promise<Readable> {
    const location = this.getObjectLocation(ownerId, resourceId);
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: location.key,
    });

    let response;
    try {
      response = await this.s3.send(command);
    } catch (error: unknown) {
      // Un problema de permisos o conexión conserva su error original.
      if (!(error instanceof NoSuchKey)) {
        throw error;
      }

      try {
        await this.uploadBackup(location, contentType);
      } catch (restoreError: unknown) {
        if (
          typeof restoreError === 'object' &&
          restoreError !== null &&
          'code' in restoreError &&
          restoreError.code === 'ENOENT'
        ) {
          throw new NotFoundException('El archivo no está disponible');
        }
        throw restoreError;
      }

      response = await this.s3.send(command);
    }

    if (!(response.Body instanceof Readable)) {
      throw new InternalServerErrorException('No fue posible leer el archivo');
    }

    return response.Body;
  }

  /** Elimina el objeto y sus copias locales; repetir la operación es seguro. */
  async deleteFile(
    ownerId: string,
    resourceId: string,
    signal?: AbortSignal,
  ): Promise<void> {
    const location = this.getObjectLocation(ownerId, resourceId);
    await this.s3.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: location.key }),
      { abortSignal: signal },
    );
    await rm(location.backupPath, { force: true });

    const directory = dirname(location.backupPath);
    let entries: string[];
    try {
      entries = await readdir(directory);
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'ENOENT'
      )
        return;
      throw error;
    }

    const prefix = `${resourceId.toLowerCase()}.`;
    for (const entry of entries) {
      if (entry.startsWith(prefix) && entry.endsWith('.tmp')) {
        await rm(join(directory, entry), { force: true });
      }
    }
  }

  /** Construye rutas internas con UUID; nunca utiliza nombres enviados por el usuario. */
  private getObjectLocation(ownerId: string, resourceId: string) {
    if (!isUUID(ownerId, '4') || !isUUID(resourceId, '4')) {
      throw new BadRequestException('Identificador de archivo inválido');
    }

    const owner = ownerId.toLowerCase();
    const resource = resourceId.toLowerCase();
    return {
      key: `${owner}/${resource}`,
      backupPath: join(this.objectsDirectory, owner, resource),
    };
  }

  /** Envía el respaldo mediante un stream, sin cargar el archivo completo en memoria. */
  private async uploadBackup(
    location: { key: string; backupPath: string },
    contentType: string,
    signal?: AbortSignal,
  ): Promise<void> {
    const file = await open(location.backupPath, 'r');
    let body: Readable | undefined;

    try {
      const info = await file.stat();
      body = file.createReadStream({ autoClose: false });
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: location.key,
          Body: body,
          ContentLength: info.size,
          ContentType: contentType,
        }),
        { abortSignal: signal },
      );
    } finally {
      body?.destroy();
      await file.close();
    }
  }
}