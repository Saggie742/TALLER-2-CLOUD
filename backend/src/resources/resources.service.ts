import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';
import type { Repository } from 'typeorm';
import type { Readable } from 'node:stream';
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
>;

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
  ) {}

  /** Lista únicamente los recursos ubicados directamente en la raíz o carpeta. */
  async listChildren(
    ownerId: string,
    dto: ListResourcesDto,
  ): Promise<ResourceResponse[]> {
    const parentId = dto.parentId ?? null;

    if (parentId !== null) {
      await this.ensureOwnedFolder(ownerId, parentId);
    }

    const resources = await this.resourcesRepository.find({
      where: {
        ownerId,
        // IsNull genera IS NULL: la raíz no incluye recursos de subcarpetas.
        parentId: parentId === null ? IsNull() : parentId,
      },
      // Carpetas primero; dentro de cada tipo ordena por nombre e identificador.
      order: { type: 'DESC', name: 'ASC', id: 'ASC' },
    });

    return resources.map((resource) => this.toResponse(resource));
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

  /** Cambia el nombre de un archivo o carpeta que pertenece al solicitante. */
  async rename(
    ownerId: string,
    resourceId: string,
    dto: RenameResourceDto,
  ): Promise<ResourceResponse> {
    const result = await this.resourcesRepository.update(
      { id: resourceId, ownerId },
      { name: dto.name },
    );

    if (result.affected !== 1) {
      throw new NotFoundException('El recurso no existe');
    }

    const resource = await this.resourcesRepository.findOneBy({
      id: resourceId,
      ownerId,
    });

    if (!resource) {
      throw new NotFoundException('El recurso no existe');
    }

    return this.toResponse(resource);
  }

  /** Obtiene el contenido únicamente de un archivo propio cuya carga terminó. */
  async getDownload(
    ownerId: string,
    resourceId: string,
  ): Promise<ResourceDownload> {
    const resource = await this.resourcesRepository.findOneBy({
      id: resourceId,
      ownerId,
      type: ResourceType.FILE,
    });

    if (!resource) {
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

  /** Reutiliza la comprobación de propietario y tipo al listar o crear. */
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
  private toResponse(resource: Resource): ResourceResponse {
    return {
      id: resource.id,
      name: resource.name,
      type: resource.type,
      ownerId: resource.ownerId,
      parentId: resource.parentId,
      createdAt: resource.createdAt,
      updatedAt: resource.updatedAt,
    };
  }
}