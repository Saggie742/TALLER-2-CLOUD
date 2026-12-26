// Habilita los metadatos utilizados por los decoradores de TypeORM.
import 'reflect-metadata';

import { ConfigModule, ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { createDatabaseOptions } from '../config/database.config';
import { environmentConfig } from '../config/environment.config';
import { Permission } from '../permissions/permission.entity';
import { Resource } from '../resources/resource.entity';
import { Upload } from '../uploads/upload.entity';
import { User } from '../users/user.entity';

// Prepara la conexión utilizada por los comandos de migración.
async function createDataSource(): Promise<DataSource> {
  // Carga las variables usando la misma configuración del backend.
  await ConfigModule.forRoot(environmentConfig);

  // Define la conexión; la CLI de TypeORM se encargará de abrirla.
  return new DataSource({
    // Reutiliza las opciones de conexión compartidas con NestJS.
    ...createDatabaseOptions(new ConfigService()),

    // Entidades que describen las tablas de nuestra aplicación.
    entities: [User, Resource, Upload, Permission],

    // Ubicación de las migraciones compiladas a JavaScript.
    migrations: ['dist/database/migrations/*.js'],
  });
}

// La CLI espera el resultado de la función y utiliza esta conexión.
export default createDataSource();