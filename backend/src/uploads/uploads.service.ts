import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import type { Repository } from 'typeorm';
import { Resource, ResourceType } from '../resources/resource.entity';
import { CreateUploadDto } from './dto/create-upload.dto';
import { Upload, UploadStatus } from './upload.entity';

// Respuesta de la API: excluye las asignaciones internas del procesamiento.
export interface UploadResponse {
  id: string;
  resourceId: string;
  name: string;
  parentId: string | null;
  status: UploadStatus;
  contentType: string;
  sizeBytes: number;
  receivedBytes: number;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
  finishedAt: Date | null;
}

@Injectable()
export class UploadsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Upload)
    private readonly uploadsRepository: Repository<Upload>,
  ) {}

  /** Crea el recurso y su registro de carga dentro de la misma transacción. */
  createUpload(ownerId: string, dto: CreateUploadDto): Promise<UploadResponse> {
    return this.dataSource.transaction(async (manager) => {
      // Usa la misma coordinación que la creación y el borrado de carpetas.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [ownerId],
      );
      const resources = manager.getRepository(Resource);
      const uploads = manager.getRepository(Upload);
      const parentId = dto.parentId ?? null;

      if (parentId !== null) {
        const parent = await resources.findOne({
          where: {
            id: parentId,
            ownerId,
            type: ResourceType.FOLDER,
            deletionRequestedAt: IsNull(),
          },
          // Mantiene la carpeta disponible hasta terminar esta transacción.
          lock: { mode: 'pessimistic_read' },
        });

        if (!parent) {
          throw new NotFoundException('La carpeta de destino no existe');
        }
      }

      const resource = await resources.save(
        resources.create({
          name: dto.name,
          type: ResourceType.FILE,
          ownerId,
          parentId,
        }),
      );

      const upload = await uploads.save(
        uploads.create({
          resourceId: resource.id,
          status: UploadStatus.RECEIVING,
          contentType: dto.contentType,
          sizeBytes: dto.sizeBytes,
        }),
      );

      return this.toResponse(upload, resource);
    });
  }

  /** Consulta una carga únicamente cuando el recurso pertenece al solicitante. */
  async findOne(ownerId: string, uploadId: string): Promise<UploadResponse> {
    const upload = await this.uploadsRepository.findOne({
      where: {
        id: uploadId,
        resource: { ownerId, deletionRequestedAt: IsNull() },
      },
      relations: { resource: true },
    });

    if (!upload) {
      throw new NotFoundException('La carga no existe');
    }

    return this.toResponse(upload, upload.resource);
  }

  /** Cancela una carga propia activa y deja su limpieza física al worker. */
  async cancel(ownerId: string, uploadId: string): Promise<UploadResponse> {
    const existing = await this.uploadsRepository.findOne({
      select: { id: true, resourceId: true },
      where: { id: uploadId, resource: { ownerId } },
    });
    if (!existing) throw new NotFoundException('La carga no existe');

    return this.dataSource.transaction(async (manager) => {
      // Conserva el mismo orden de coordinación que el borrado de carpetas.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [ownerId],
      );
      const resources = manager.getRepository(Resource);
      const uploads = manager.getRepository(Upload);
      const resource = await resources.findOne({
        where: {
          id: existing.resourceId,
          ownerId,
          type: ResourceType.FILE,
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!resource) throw new NotFoundException('La carga no existe');

      const upload = await uploads.findOne({
        where: { id: uploadId, resourceId: resource.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!upload) throw new NotFoundException('La carga no existe');
      if (
        upload.status === UploadStatus.COMPLETED ||
        upload.status === UploadStatus.FAILED
      ) {
        throw new ConflictException('Esta carga ya terminó');
      }

      if (upload.status !== UploadStatus.CANCELLED) {
        await uploads.update(upload.id, {
          status: UploadStatus.CANCELLED,
          finishedAt: () => 'CURRENT_TIMESTAMP',
          errorMessage: null,
        });
        // La reserva se libera cuando la transferencia se detiene, o al vencer.
      }
      if (resource.deletionRequestedAt === null) {
        await resources.update(resource.id, {
          deletionRequestedAt: () => 'CURRENT_TIMESTAMP',
        });
      }

      const cancelled = await uploads.findOneByOrFail({ id: upload.id });
      return this.toResponse(cancelled, resource);
    });
  }

  /** Selecciona los datos públicos del progreso y del archivo vinculado. */
  private toResponse(upload: Upload, resource: Resource): UploadResponse {
    return {
      id: upload.id,
      resourceId: resource.id,
      name: resource.name,
      parentId: resource.parentId,
      status: upload.status,
      contentType: upload.contentType,
      sizeBytes: upload.sizeBytes,
      receivedBytes: upload.receivedBytes,
      errorMessage: upload.errorMessage ?? null,
      createdAt: upload.createdAt,
      updatedAt: upload.updatedAt,
      finishedAt: upload.finishedAt ?? null,
    };
  }
}