import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import type { Repository } from 'typeorm';
import type { Readable } from 'node:stream';
import { PermissionRole } from '../permissions/permission.entity';
import { PermissionsService } from '../permissions/permissions.service';
import type { ResourceAccess } from '../permissions/permissions.service';
import { StorageService } from '../storage/storage.service';
import { Upload, UploadStatus } from '../uploads/upload.entity';
import { CreateFolderDto } from './dto/create-folder.dto';
import { ListResourcesDto } from './dto/list-resources.dto';
import { RenameResourceDto } from './dto/rename-resource.dto';
import { Resource, ResourceType } from './resource.entity';

// Datos del recurso que devuelve la API, sin cargar sus relaciones.
export type ResourceResponse = Pick<
  Resource,
  'id' | 'name' | 'type' | 'ownerId' | 'parentId' | 'createdAt' | 'updatedAt'
> & { access: ResourceAccess };

// Datos necesarios para construir una respuesta de descarga mediante streaming.
export interface ResourceDownload {
  stream: Readable;
  name: string;
  contentType: string;
  sizeBytes: number;
}

export interface ResourceDeletionResponse {
  resourceId: string;
  status: 'deleting';
}

@Injectable()
export class ResourcesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Resource)
    private readonly resourcesRepository: Repository<Resource>,
    private readonly storageService: StorageService,
    private readonly permissionsService: PermissionsService,
  ) {}

  /** Lista la raíz propia o los elementos de una carpeta a la que existe acceso. */
  async listChildren(
    userId: string,
    dto: ListResourcesDto,
  ): Promise<ResourceResponse[]> {
    const parentId = dto.parentId ?? null;

    if (parentId !== null) {
      const { resource } = await this.permissionsService.requireAccess(
        userId,
        parentId,
      );
      if (resource.type !== ResourceType.FOLDER) {
        throw new NotFoundException('La carpeta de destino no existe');
      }
    }

    const resources = await this.resourcesRepository.find({
      // IsNull genera IS NULL: la raíz no incluye recursos de subcarpetas.
      // La raíz contiene recursos propios; una carpeta compartida conserva su dueño.
      where:
        parentId === null
          ? {
              ownerId: userId,
              parentId: IsNull(),
              deletionRequestedAt: IsNull(),
            }
          : { parentId, deletionRequestedAt: IsNull() },
      // Carpetas primero; dentro de cada tipo ordena por nombre e identificador.
      order: { type: 'DESC', name: 'ASC', id: 'ASC' },
    });

    return Promise.all(
      resources.map(async (resource) => {
        const { access } = await this.permissionsService.requireAccess(
          userId,
          resource.id,
        );
        return this.toResponse(resource, access);
      }),
    );
  }

  /** Crea una carpeta en la raíz del propietario o dentro de otra carpeta suya. */
  async createFolder(
    ownerId: string,
    dto: CreateFolderDto,
  ): Promise<ResourceResponse> {
    return this.dataSource.transaction(async (manager) => {
      // Coordina las creaciones con el borrado de ramas del mismo propietario.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [ownerId],
      );
      const resources = manager.getRepository(Resource);
      const parentId = dto.parentId ?? null;

      if (parentId !== null) {
        const parent = await resources.findOneBy({
          id: parentId,
          ownerId,
          type: ResourceType.FOLDER,
          deletionRequestedAt: IsNull(),
        });
        // Una carpeta ajena recibe la misma respuesta que una inexistente.
        if (!parent) {
          throw new NotFoundException('La carpeta de destino no existe');
        }
      }

      // El propietario viene de la sesión y el tipo lo decide el backend.
      const folder = resources.create({
        name: dto.name,
        type: ResourceType.FOLDER,
        ownerId,
        parentId,
      });
      return this.toResponse(await resources.save(folder));
    });
  }

  /** Cambia el nombre cuando la cuenta es propietaria o tiene permiso de edición. */
  async rename(
    userId: string,
    resourceId: string,
    dto: RenameResourceDto,
  ): Promise<ResourceResponse> {
    const { resource: authorized, access } =
      await this.permissionsService.requireAccess(
        userId,
        resourceId,
        PermissionRole.EDIT,
      );
    const result = await this.resourcesRepository.update(
      {
        id: resourceId,
        ownerId: authorized.ownerId,
        deletionRequestedAt: IsNull(),
      },
      { name: dto.name },
    );

    if (result.affected !== 1) {
      throw new NotFoundException('El recurso no existe');
    }

    const resource = await this.resourcesRepository.findOneBy({
      id: resourceId,
      ownerId: authorized.ownerId,
      deletionRequestedAt: IsNull(),
    });

    if (!resource) {
      throw new NotFoundException('El recurso no existe');
    }

    return this.toResponse(resource, access);
  }

  /** Descarga un archivo completado cuando existe acceso propio o compartido. */
  async getDownload(
    userId: string,
    resourceId: string,
  ): Promise<ResourceDownload> {
    const { resource: authorized } =
      await this.permissionsService.requireAccess(userId, resourceId);
    if (authorized.type !== ResourceType.FILE) {
      throw new NotFoundException('El archivo no existe');
    }

    let stream: Readable | undefined;
    try {
      return await this.dataSource.transaction(async (manager) => {
        // La limpieza espera si una descarga está reponiendo el objeto en S3.
        const resource = await manager.getRepository(Resource).findOne({
          where: {
            id: resourceId,
            ownerId: authorized.ownerId,
            deletionRequestedAt: IsNull(),
          },
          lock: { mode: 'pessimistic_read' },
        });
        if (!resource) throw new NotFoundException('El recurso no existe');

        const upload = await manager.getRepository(Upload).findOneBy({
          resourceId: resource.id,
        });
        if (!upload || upload.status !== UploadStatus.COMPLETED) {
          throw new ConflictException(
            'El archivo aún no está disponible para descargar',
          );
        }

        stream = await this.storageService.getFile(
          resource.ownerId,
          resource.id,
          upload.contentType,
        );
        return {
          stream,
          name: resource.name,
          contentType: upload.contentType,
          sizeBytes: upload.sizeBytes,
        };
      });
    } catch (error: unknown) {
      stream?.destroy();
      throw error;
    }
  }

  /** Marca toda la rama y cancela sus cargas; el worker termina la limpieza. */
  async requestDeletion(
    userId: string,
    resourceId: string,
  ): Promise<ResourceDeletionResponse> {
    const { resource: authorized } =
      await this.permissionsService.requireAccess(
        userId,
        resourceId,
        PermissionRole.EDIT,
      );

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [authorized.ownerId],
      );
      const resource = await manager.getRepository(Resource).findOne({
        where: { id: resourceId, deletionRequestedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!resource) throw new NotFoundException('El recurso no existe');

      // Revalida el permiso después de esperar por otra operación de la rama.
      await this.permissionsService.requireAccess(
        userId,
        resourceId,
        PermissionRole.EDIT,
        manager,
      );
      await manager.query(
        `WITH RECURSIVE branch AS (
          SELECT id FROM resources WHERE id = $1
          UNION
          SELECT child.id FROM resources child
          JOIN branch parent ON child.parent_id = parent.id
        ), marked AS (
          UPDATE resources
          SET deletion_requested_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id IN (SELECT id FROM branch)
            AND deletion_requested_at IS NULL
          RETURNING id
        )
        UPDATE uploads
        SET status = 'cancelled', finished_at = CURRENT_TIMESTAMP,
            error_message = NULL, updated_at = CURRENT_TIMESTAMP
        WHERE resource_id IN (SELECT id FROM marked)
          AND status IN ('receiving', 'pending', 'processing')`,
        [resource.id],
      );
      // Las reservas activas se conservan hasta que su proceso se detenga.
    });

    return { resourceId, status: 'deleting' };
  }

  /** Define explícitamente los campos que recibe el cliente. */
  private toResponse(
    resource: Resource,
    access: ResourceAccess = 'owner',
  ): ResourceResponse {
    return {
      id: resource.id,
      name: resource.name,
      type: resource.type,
      ownerId: resource.ownerId,
      parentId: resource.parentId,
      createdAt: resource.createdAt,
      updatedAt: resource.updatedAt,
      access,
    };
  }
}