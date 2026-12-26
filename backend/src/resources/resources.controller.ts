import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
  UnauthorizedException,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { CreateFolderDto } from './dto/create-folder.dto';
import { ListResourcesDto } from './dto/list-resources.dto';
import { RenameResourceDto } from './dto/rename-resource.dto';
import { ResourcesService } from './resources.service';
import type {
  ResourceDeletionResponse,
  ResourceResponse,
} from './resources.service';

@Controller('api/resources')
@UseGuards(JwtAuthGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class ResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  /** GET /api/resources: lista la raíz o la carpeta indicada mediante parentId. */
  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @Query() query: ListResourcesDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ResourceResponse[]> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.resourcesService.listChildren(request.user.id, query);
  }

  /** POST /api/resources/folders: crea una carpeta para la cuenta autenticada. */
  @Post('folders')
  @Header('Cache-Control', 'no-store')
  createFolder(
    @Body() dto: CreateFolderDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ResourceResponse> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.resourcesService.createFolder(request.user.id, dto);
  }

  /** PATCH /api/resources/:id: cambia el nombre cuando existe permiso de edición. */
  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  rename(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: RenameResourceDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<ResourceResponse> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.resourcesService.rename(request.user.id, id, dto);
  }

  /** DELETE /api/resources/:id: solicita el borrado del recurso y sus hijos. */
  @Delete(':id')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'no-store')
  remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<ResourceDeletionResponse> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }
    return this.resourcesService.requestDeletion(request.user.id, id);
  }

  /** GET /api/resources/:id/download: descarga un archivo con su nombre original. */
  @Get(':id/download')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<StreamableFile> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    const file = await this.resourcesService.getDownload(request.user.id, id);

    // Codifica el nombre para admitir Unicode sin introducir caracteres de cabecera.
    const encodedName = encodeURIComponent(file.name).replace(
      /['()*]/g,
      (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    );

    return new StreamableFile(file.stream, {
      type: file.contentType,
      length: file.sizeBytes,
      disposition: `attachment; filename="${encodedName}"; filename*=UTF-8''${encodedName}`,
    });
  }
}