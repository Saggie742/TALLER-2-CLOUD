import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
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
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  /** Crea o actualiza un permiso directo por decisión del propietario. */
  async share(
    ownerId: string,
    resourceId: string,
    dto: ShareResourceDto,
  ): Promise<PermissionResponse> {
    await this.ensureOwner(ownerId, resourceId);

    const user = await this.usersRepository.findOneBy({
      username: dto.username,
    });

    if (!user) {
      throw new NotFoundException('El usuario no existe');
    }

    if (user.id === ownerId) {
      throw new BadRequestException(
        'El propietario ya tiene control del recurso',
      );
    }

    await this.permissionsRepository.upsert(
      {
        resourceId,
        userId: user.id,
        role: dto.role,
      },
      ['resourceId', 'userId'],
    );

    const permission = await this.permissionsRepository.findOneBy({
      resourceId,
      userId: user.id,
    });

    if (!permission) {
      throw new NotFoundException('El permiso ya no existe');
    }

    return this.toPermissionResponse(permission, user.username);
  }

  /** Lista los permisos asignados directamente al recurso del propietario. */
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

  /** Quita el permiso directo; otro heredado puede seguir dando acceso. */
  async revoke(
    ownerId: string,
    resourceId: string,
    userId: string,
  ): Promise<void> {
    await this.ensureOwner(ownerId, resourceId);

    await this.permissionsRepository.delete({
      resourceId,
      userId,
    });
  }

  /** Devuelve el recurso cuando existe acceso suficiente en esta petición. */
  async requireAccess(
    userId: string,
    resourceId: string,
    required = PermissionRole.READ,
  ): Promise<{ resource: Resource; access: ResourceAccess }> {
    const resource = await this.resourcesRepository.findOneBy({
      id: resourceId,
    });

    if (!resource) {
      throw new NotFoundException('El recurso no existe');
    }

    const access = await this.resolveAccess(userId, resource);

    if (!access) {
      throw new NotFoundException('El recurso no existe');
    }

    if (required === PermissionRole.EDIT && access === PermissionRole.READ) {
      throw new ForbiddenException('Se requiere permiso de edición');
    }

    return { resource, access };
  }

  /** Muestra los recursos compartidos directamente con la cuenta actual. */
  async listShared(userId: string): Promise<SharedResourceResponse[]> {
    const permissions = await this.permissionsRepository.find({
      where: { userId },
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

  /** Prioriza propietario y después el mayor permiso directo o heredado. */
  private async resolveAccess(
    userId: string,
    resource: Resource,
  ): Promise<ResourceAccess | null> {
    if (resource.ownerId === userId) return 'owner';

    const permissions = await this.permissionsRepository
      .createQueryBuilder('permission')
      .where('permission.userId = :userId', { userId })
      .andWhere(
        `permission.resourceId IN (
          WITH RECURSIVE ancestors AS (
            SELECT id, parent_id
            FROM resources
            WHERE id = :resourceId

            UNION

            SELECT parent.id, parent.parent_id
            FROM resources parent
            JOIN ancestors child ON parent.id = child.parent_id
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
  ): Promise<void> {
    const resource = await this.resourcesRepository.findOneBy({
      id: resourceId,
      ownerId,
    });

    if (!resource) {
      throw new NotFoundException('El recurso no existe');
    }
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