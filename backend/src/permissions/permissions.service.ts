import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';
import type { EntityManager, Repository } from 'typeorm';
import { Resource } from '../resources/resource.entity';
import { User } from '../users/user.entity';
import { ShareResourceDto } from './dto/share-resource.dto';
import { Permission, PermissionRole } from './permission.entity';

// owner se calcula desde resources; no se guarda como un permiso compartido.
export type ResourceAccess = 'owner' | PermissionRole;

export interface PermissionResponse {
  resourceId: string;
  userId: string;
  username: string;
  role: PermissionRole;
  createdAt: Date;
  updatedAt: Date;
}

export type SharedResourceResponse = Pick<
  Resource,
  'id' | 'name' | 'type' | 'ownerId' | 'parentId' | 'createdAt' | 'updatedAt'
> & { access: ResourceAccess };

@Injectable()
export class PermissionsService {
  constructor(
    @InjectRepository(Permission)
    private readonly permissionsRepository: Repository<Permission>,
    @InjectRepository(Resource)
    private readonly resourcesRepository: Repository<Resource>,
  ) {}

  /** Crea o actualiza un permiso directo, exclusivamente por decisión del propietario. */
  async share(
    ownerId: string,
    resourceId: string,
    dto: ShareResourceDto,
  ): Promise<PermissionResponse> {
    return this.permissionsRepository.manager.transaction(async (manager) => {
      await this.ensureOwner(ownerId, resourceId, manager);
      const permissions = manager.getRepository(Permission);
      const user = await manager.getRepository(User).findOneBy({
        username: dto.username,
      });
      if (!user) throw new NotFoundException('El usuario no existe');
      if (user.id === ownerId) {
        throw new BadRequestException(
          'El propietario ya tiene control del recurso',
        );
      }

      await permissions.upsert(
        { resourceId, userId: user.id, role: dto.role },
        ['resourceId', 'userId'],
      );
      const permission = await permissions.findOneBy({
        resourceId,
        userId: user.id,
      });
      if (!permission) throw new NotFoundException('El permiso ya no existe');
      return this.toPermissionResponse(permission, user.username);
    });
  }

  /** Lista los permisos asignados directamente al recurso que administra el propietario. */
  async listDirect(
    ownerId: string,
    resourceId: string,
  ): Promise<PermissionResponse[]> {
    await this.ensureOwner(ownerId, resourceId);
    const permissions = await this.permissionsRepository.find({
      where: { resourceId },
      relations: { user: true },
      order: { createdAt: 'ASC', userId: 'ASC' },
    });
    return permissions.map((permission) =>
      this.toPermissionResponse(permission, permission.user.username),
    );
  }

  /** Quita solo el permiso directo; otro permiso heredado puede seguir dando acceso. */
  async revoke(
    ownerId: string,
    resourceId: string,
    userId: string,
  ): Promise<void> {
    await this.permissionsRepository.manager.transaction(async (manager) => {
      await this.ensureOwner(ownerId, resourceId, manager);
      await manager.getRepository(Permission).delete({ resourceId, userId });
    });
  }

  /** Devuelve el recurso cuando existe un acceso suficiente en esta petición. */
  async requireAccess(
    userId: string,
    resourceId: string,
    required = PermissionRole.READ,
    manager?: EntityManager,
  ): Promise<{ resource: Resource; access: ResourceAccess }> {
    const resources =
      manager?.getRepository(Resource) ?? this.resourcesRepository;
    const resource = await resources.findOneBy({
      id: resourceId,
      deletionRequestedAt: IsNull(),
    });
    if (!resource) throw new NotFoundException('El recurso no existe');
    const access = await this.resolveAccess(userId, resource, manager);
    if (!access) throw new NotFoundException('El recurso no existe');
    if (required === PermissionRole.EDIT && access === PermissionRole.READ) {
      throw new ForbiddenException('Se requiere permiso de edición');
    }
    return { resource, access };
  }

  /** Muestra los recursos compartidos directamente con la cuenta actual. */
  async listShared(userId: string): Promise<SharedResourceResponse[]> {
    const permissions = await this.permissionsRepository.find({
      where: { userId, resource: { deletionRequestedAt: IsNull() } },
      relations: { resource: true },
      order: { updatedAt: 'DESC', resourceId: 'ASC' },
    });
    const shared = await Promise.all(
      permissions.map(async (permission) => {
        const resource = permission.resource;
        if (resource.ownerId === userId) return null;
        const access = await this.resolveAccess(userId, resource);
        if (!access) return null;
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
      }),
    );
    return shared.filter(
      (resource): resource is SharedResourceResponse => resource !== null,
    );
  }

  /** Prioriza propietario y después el mayor permiso del recurso o sus antecesores. */
  private async resolveAccess(
    userId: string,
    resource: Resource,
    manager?: EntityManager,
  ): Promise<ResourceAccess | null> {
    if (resource.ownerId === userId) return 'owner';

    const repository =
      manager?.getRepository(Permission) ?? this.permissionsRepository;
    const permissions = await repository
      .createQueryBuilder('permission')
      .where('permission.userId = :userId', { userId })
      .andWhere(
        `permission.resourceId IN (
        WITH RECURSIVE ancestors AS (
          SELECT id, parent_id FROM resources
          WHERE id = :resourceId AND deletion_requested_at IS NULL
          UNION
          SELECT parent.id, parent.parent_id
          FROM resources parent
          JOIN ancestors child ON parent.id = child.parent_id
          WHERE parent.deletion_requested_at IS NULL
        )
        SELECT id FROM ancestors
      )`,
        { resourceId: resource.id },
      )
      .getMany();

    if (
      permissions.some((permission) => permission.role === PermissionRole.EDIT)
    ) {
      return PermissionRole.EDIT;
    }
    return permissions.length > 0 ? PermissionRole.READ : null;
  }

  private async ensureOwner(
    ownerId: string,
    resourceId: string,
    manager?: EntityManager,
  ): Promise<void> {
    const resources =
      manager?.getRepository(Resource) ?? this.resourcesRepository;
    const resource = await resources.findOne({
      where: { id: resourceId, ownerId, deletionRequestedAt: IsNull() },
      // Un permiso nuevo no puede confirmarse mientras el recurso se elimina.
      lock: manager ? { mode: 'pessimistic_read' } : undefined,
    });
    if (!resource) throw new NotFoundException('El recurso no existe');
  }

  private toPermissionResponse(
    permission: Permission,
    username: string,
  ): PermissionResponse {
    return {
      resourceId: permission.resourceId,
      userId: permission.userId,
      username,
      role: permission.role,
      createdAt: permission.createdAt,
      updatedAt: permission.updatedAt,
    };
  }
}