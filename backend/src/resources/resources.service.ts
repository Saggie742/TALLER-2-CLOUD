import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';
import type { Repository } from 'typeorm';
import { CreateFolderDto } from './dto/create-folder.dto';
import { ListResourcesDto } from './dto/list-resources.dto';
import { Resource, ResourceType } from './resource.entity';

// Datos del recurso que devuelve la API, sin cargar sus relaciones.
export type ResourceResponse = Pick<
  Resource,
  'id' | 'name' | 'type' | 'ownerId' | 'parentId' | 'createdAt' | 'updatedAt'
>;

@Injectable()
export class ResourcesService {
  constructor(
    @InjectRepository(Resource)
    private readonly resourcesRepository: Repository<Resource>,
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