import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import type { Repository } from 'typeorm';
import { User } from './user.entity';

// Datos de la cuenta que podemos devolver sin incluir el hash.
export type PublicUser = Pick<User, 'id' | 'username' | 'createdAt'>;

@Injectable()
export class UsersService {
  // Nest entrega el repositorio que administra la tabla users.
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  /** Recupera los datos públicos de una cuenta por su identificador. */
  async findPublicById(id: string): Promise<PublicUser | null> {
    const user = await this.usersRepository.findOneBy({ id });

    if (!user) {
      return null;
    }

    return {
      id: user.id,
      username: user.username,
      createdAt: user.createdAt,
    };
  }

  /** Busca una cuenta incluyendo su hash, exclusivamente para autenticación. */
  findForAuthentication(username: string): Promise<User | null> {
    // Recupera explícitamente el campo marcado con select: false en la entidad.
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.username = :username', {
        username: username.trim().toLowerCase(),
      })
      .getOne();
  }

  // Guarda la cuenta con un hash ya calculado y devuelve sus datos públicos.
  async create(username: string, passwordHash: string): Promise<PublicUser> {
    const user = this.usersRepository.create({
      username: username.trim().toLowerCase(),
      passwordHash,
    });

    try {
      const savedUser = await this.usersRepository.save(user);

      // Construimos la respuesta explícitamente para excluir el hash.
      return {
        id: savedUser.id,
        username: savedUser.username,
        createdAt: savedUser.createdAt,
      };
    } catch (error: unknown) {
      // PostgreSQL utiliza 23505 cuando se viola una restricción de unicidad.
      if (error instanceof QueryFailedError) {
        const databaseError: unknown = error.driverError;

        if (
          typeof databaseError === 'object' &&
          databaseError !== null &&
          'code' in databaseError &&
          databaseError.code === '23505'
        ) {
          throw new ConflictException(
            'El nombre de usuario ya está registrado',
          );
        }
      }

      // Conserva el error original si la causa es diferente.
      throw error;
    }
  }
}