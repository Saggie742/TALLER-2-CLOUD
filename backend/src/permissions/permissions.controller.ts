import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { ShareResourceDto } from './dto/share-resource.dto';
import { PermissionsService } from './permissions.service';
import type {
  PermissionResponse,
  SharedResourceResponse,
} from './permissions.service';

@Controller('api/permissions')
@UseGuards(JwtAuthGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  /** GET /api/permissions/shared: recursos compartidos con la sesión actual. */
  @Get('shared')
  @Header('Cache-Control', 'no-store')
  listShared(
    @Req() request: AuthenticatedRequest,
  ): Promise<SharedResourceResponse[]> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.permissionsService.listShared(request.user.id);
  }

  /** PUT /api/permissions/:id: asigna o cambia un permiso por nombre de usuario. */
  @Put(':id')
  @Header('Cache-Control', 'no-store')
  share(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ShareResourceDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<PermissionResponse> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.permissionsService.share(request.user.id, id, dto);
  }

  /** GET /api/permissions/:id: permisos directos administrados por el propietario. */
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  listDirect(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<PermissionResponse[]> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.permissionsService.listDirect(request.user.id, id);
  }

  /** DELETE /api/permissions/:id/:userId: revoca un permiso directo. */
  @Delete(':id/:userId')
  @HttpCode(204)
  revoke(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<void> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.permissionsService.revoke(request.user.id, id, userId);
  }
}