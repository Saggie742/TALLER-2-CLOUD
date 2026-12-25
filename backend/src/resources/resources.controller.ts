import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { CreateFolderDto } from './dto/create-folder.dto';
import { ListResourcesDto } from './dto/list-resources.dto';
import { ResourcesService } from './resources.service';
import type { ResourceResponse } from './resources.service';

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
}