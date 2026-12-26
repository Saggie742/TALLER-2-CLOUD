import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';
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

@Injectable()
export class ResourcesService {
  constructor(
    @InjectRepository(Resource)
    private readonly resourcesRepository: Repository<Resource>,
    @InjectRepository(Upload)
    private readonly uploadsRepository: Repository<Upload>,
    private readonly storageService: StorageService,
    private readonly permissionsService: PermissionsService,
  ) {}

  /** Lista la raíz propia o los elementos de una carpeta accesible. */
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
          ? { ownerId: userId, parentId: IsNull() }
          : { parentId },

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
    const parentId = dto.parentId ?? null;

    if (parentId !== null) {
      await this.ensureOwnedFolder(ownerId, parentId);
    }

    // El propietario viene de la sesión y el tipo lo decide el backend.
    const folder = this.resourcesRepository.create({
      name: dto.name,
      type: ResourceType.FOLDER,
      ownerId,
      parentId,
    });

    const savedFolder = await this.resourcesRepository.save(folder);
    return this.toResponse(savedFolder);
  }

  /** Cambia el nombre si la cuenta es propietaria o tiene edición. */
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
      { id: resourceId, ownerId: authorized.ownerId },
      { name: dto.name },
    );

    if (result.affected !== 1) {
      throw new NotFoundException('El recurso no existe');
    }

    const resource = await this.resourcesRepository.findOneBy({
      id: resourceId,
      ownerId: authorized.ownerId,
    });

    if (!resource) {
      throw new NotFoundException('El recurso no existe');
    }

    return this.toResponse(resource, access);
  }

  /** Descarga un archivo completado con acceso propio o compartido. */
  async getDownload(
    userId: string,
    resourceId: string,
  ): Promise<ResourceDownload> {
    const { resource } = await this.permissionsService.requireAccess(
      userId,
      resourceId,
    );

    if (resource.type !== ResourceType.FILE) {
      throw new NotFoundException('El archivo no existe');
    }

    const upload = await this.uploadsRepository.findOneBy({
      resourceId: resource.id,
    });

    if (!upload || upload.status !== UploadStatus.COMPLETED) {
      throw new ConflictException(
        'El archivo aún no está disponible para descargar',
      );
    }

    const stream = await this.storageService.getFile(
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
  }

  /** Comprueba que la carpeta de destino para crear pertenezca al propietario. */
  private async ensureOwnedFolder(
    ownerId: string,
    folderId: string,
  ): Promise<void> {
    const folder = await this.resourcesRepository.findOneBy({
      id: folderId,
      ownerId,
      type: ResourceType.FOLDER,
    });

    // Una carpeta ajena recibe la misma respuesta que una inexistente.
    if (!folder) {
      throw new NotFoundException('La carpeta de destino no existe');
    }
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