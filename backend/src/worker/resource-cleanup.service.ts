import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Resource, ResourceType } from '../resources/resource.entity';
import { StorageService } from '../storage/storage.service';
import { Upload } from '../uploads/upload.entity';

const CLEANUP_INTERVAL_MS = 5_000;
const BATCH_SIZE = 20;

@Injectable()
export class ResourceCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ResourceCleanupService.name);
  private readonly shutdown = new AbortController();
  private readonly incomingDirectory: string;
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<void>;

  constructor(
    private readonly dataSource: DataSource,
    private readonly storageService: StorageService,
    config: ConfigService,
  ) {
    this.incomingDirectory = join(
      resolve(config.getOrThrow<string>('STORAGE_DIRECTORY')),
      'incoming',
    );
  }

  /** Trabaja dentro del proceso worker, incluso cuando SQS no está disponible. */
  async onModuleInit(): Promise<void> {
    await mkdir(this.incomingDirectory, { recursive: true });
    this.timer = setInterval(() => this.schedule(), CLEANUP_INTERVAL_MS);
    this.timer.unref();
    this.schedule();
  }

  /** Termina la limpieza actual antes de cerrar las conexiones. */
  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    this.shutdown.abort();
    await this.running;
  }

  private schedule(): void {
    if (this.running || this.shutdown.signal.aborted) return;
    this.running = this.sweep()
      .catch(() => {
        if (!this.shutdown.signal.aborted) {
          this.logger.warn('La limpieza pendiente se reintentará');
        }
      })
      .finally(() => {
        this.running = undefined;
      });
  }

  /** Limita cada tanda y permite avanzar aunque falle un recurso concreto. */
  private async sweep(): Promise<void> {
    const attempted: string[] = [];
    for (let count = 0; count < BATCH_SIZE; count++) {
      if (this.shutdown.signal.aborted) return;
      const id = await this.cleanOne(attempted);
      if (!id) return;
      attempted.push(id);
    }
  }

  /** El bloqueo impide que dos workers limpien simultáneamente el mismo recurso. */
  private async cleanOne(attempted: string[]): Promise<string | undefined> {
    let resourceId: string | undefined;
    try {
      const deleted = await this.dataSource.transaction(async (manager) => {
        const resources = manager.getRepository(Resource);
        const query = resources
          .createQueryBuilder('resource')
          .where('resource.deletionRequestedAt IS NOT NULL')
          // Primero se retiran los hijos; una carpeta se borra cuando queda vacía.
          .andWhere(
            'NOT EXISTS (SELECT 1 FROM resources child WHERE child.parent_id = resource.id)',
          )
          // Una carga activa conserva sus archivos hasta liberar o vencer la reserva.
          .andWhere(
            `NOT EXISTS (
              SELECT 1 FROM uploads upload
              WHERE upload.resource_id = resource.id
                AND upload.lease_token IS NOT NULL
                AND upload.lease_expires_at >= CURRENT_TIMESTAMP
            )`,
          )
          .orderBy('resource.deletionRequestedAt', 'ASC')
          .addOrderBy('resource.id', 'ASC')
          .take(1)
          .setLock('pessimistic_write')
          .setOnLocked('skip_locked');

        if (attempted.length > 0) {
          query.andWhere('resource.id NOT IN (:...attempted)', { attempted });
        }

        const resource = await query.getOne();
        if (!resource) return undefined;
        resourceId = resource.id;

        if (resource.type === ResourceType.FILE) {
          const upload = await manager.getRepository(Upload).findOneBy({
            resourceId: resource.id,
          });
          await this.storageService.deleteFile(
            resource.ownerId,
            resource.id,
            AbortSignal.any([
              this.shutdown.signal,
              AbortSignal.timeout(10_000),
            ]),
          );
          if (upload) await this.removeIncoming(upload.id);
        }

        // Los permisos y la carga se eliminan mediante sus claves foráneas CASCADE.
        await resources.delete(resource.id);
        return resource.id;
      });

      if (deleted) this.logger.log(`Recurso ${deleted} eliminado`);
      return deleted;
    } catch {
      if (!resourceId) throw new Error('No fue posible consultar los borrados');
      if (!this.shutdown.signal.aborted) {
        this.logger.warn(`El borrado de ${resourceId} se reintentará`);
      }
      // La transacción conserva el registro para intentar nuevamente su limpieza.
      return resourceId;
    }
  }

  /** Retira tanto la entrada completa como los temporales de reservas anteriores. */
  private async removeIncoming(uploadId: string): Promise<void> {
    await rm(join(this.incomingDirectory, uploadId), { force: true });
    const entries = await readdir(this.incomingDirectory);
    for (const entry of entries) {
      if (entry.startsWith(`${uploadId}.`) && entry.endsWith('.part')) {
        await rm(join(this.incomingDirectory, entry), { force: true });
      }
    }
  }
}