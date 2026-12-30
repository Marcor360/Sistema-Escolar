import { Body, Controller, Get, Header, Param, ParseIntPipe, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ArchivosService } from '../archivos/archivos.service';
import { ApiErroresOperacion } from '../common/api-operacion';
import { contentDisposition } from '../common/content-disposition';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { CancelarDocumentoDto, EmitirDocumentoDto, ListarDocumentosDto } from './documentos.dto';
import { DocumentosService } from './documentos.service';

function enviarPdf(res: Response, { nombre, contenido }: { nombre: string; contenido: Buffer }) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', contentDisposition(nombre, 'attachment'));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(contenido);
}

/** Rutas sin sesión: la verificación pública y la descarga con enlace firmado. */
@ApiErroresOperacion() @ApiTags('documentos')
@Controller('documentos')
export class DocumentosPublicosController {
  constructor(private readonly service: DocumentosService, private readonly archivos: ArchivosService) {}

  @ApiOperation({ summary: 'Verificación pública de una constancia o kárdex por el código de su QR' })
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('verificar/:codigo') @Header('Cache-Control', 'no-store')
  verificar(@Param('codigo') codigo: string) { return this.service.verificar(codigo); }

  @Get(':id/descarga')
  async descargar(@Param('id', ParseIntPipe) id: number, @Query('t') token: string, @Res() res: Response) {
    enviarPdf(res, await this.service.pdfPropio(id, await this.archivos.usuarioDocumento(id, token)));
  }
}

@ApiErroresOperacion() @ApiTags('documentos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('documentos')
export class DocumentosController {
  constructor(private readonly service: DocumentosService, private readonly archivos: ArchivosService) {}

  @Get('mios') @Roles('ALUMNO')
  propios(@CurrentUser() user: JwtUser) { return this.service.listarPropios(user); }
  @Get(':id/enlace') @Roles('ALUMNO')
  async enlace(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: JwtUser) {
    await this.service.exigirPropio(id, user);
    return this.archivos.enlaceDocumento(id, user);
  }

  @Get() @Roles('ADMINISTRATIVO')
  listar(@Query() query: ListarDocumentosDto, @CurrentUser() user: JwtUser) { return this.service.listar(query.alumnoId, user); }
  @ApiOperation({ summary: 'Emitir constancia o kárdex con folio y código QR; el contenido queda fijo' })
  @Post() @Roles('ADMINISTRATIVO')
  emitir(@Body() dto: EmitirDocumentoDto, @CurrentUser() user: JwtUser) { return this.service.emitir(dto, user); }
  @Post(':id/cancelar') @Roles('ADMINISTRATIVO')
  cancelar(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelarDocumentoDto, @CurrentUser() user: JwtUser) {
    return this.service.cancelar(id, dto.motivo, user);
  }
  @Get(':id/pdf') @Roles('ADMINISTRATIVO')
  async pdf(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: JwtUser, @Res() res: Response) {
    enviarPdf(res, await this.service.pdf(id, user));
  }
}
