import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UnauthorizedException,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { CreateUploadDto } from './dto/create-upload.dto';
import { UploadContentService } from './upload-content.service';
import { UploadsService } from './uploads.service';
import type { UploadResponse } from './uploads.service';

@Controller('api/uploads')
@UseGuards(JwtAuthGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class UploadsController {
  constructor(
    private readonly uploadsService: UploadsService,
    private readonly uploadContentService: UploadContentService,
  ) {}

  /** POST /api/uploads: registra el archivo antes de recibir su contenido. */
  @Post()
  @Header('Cache-Control', 'no-store')
  create(
    @Body() dto: CreateUploadDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<UploadResponse> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.uploadsService.createUpload(request.user.id, dto);
  }

  /** PUT /api/uploads/:id/content: recibe los bytes y acepta su procesamiento. */
  @Put(':id/content')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  receiveContent(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<UploadResponse> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.uploadContentService.receive(request.user.id, id, request);
  }

  /** POST /api/uploads/:id/cancel: cancela una carga propia que sigue activa. */
  @Post(':id/cancel')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<UploadResponse> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.uploadsService.cancel(request.user.id, id);
  }

  /** GET /api/uploads/:id: consulta el estado de una carga propia. */
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<UploadResponse> {
    if (!request.user) {
      throw new UnauthorizedException('Debes iniciar sesión');
    }

    return this.uploadsService.findOne(request.user.id, id);
  }
}