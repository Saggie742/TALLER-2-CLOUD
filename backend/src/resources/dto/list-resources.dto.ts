import { IsOptional, IsUUID } from 'class-validator';

export class ListResourcesDto {
  // Sin parentId se consulta la raíz; con UUID, el contenido de esa carpeta.
  @IsOptional()
  @IsUUID('4', { message: 'parentId debe ser un UUID válido' })
  parentId?: string;
}