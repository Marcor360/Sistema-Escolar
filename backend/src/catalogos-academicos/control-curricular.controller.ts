import type { Response } from 'express';
import { Body, Controller, Get, Header, Param, ParseIntPipe, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/roles.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';
import { PaginacionDto } from '../common/paginacion.dto';
import { ControlCurricularService } from './control-curricular.service';
import { ResolucionDto, RvoeDto, CertificacionDto, RevisionResolucionDto, VincularRevisionDto } from './control-curricular.dto';

@ApiTags('control-curricular') @ApiBearerAuth()
@Controller('academico/control-curricular')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMINISTRATIVO')
export class ControlCurricularController {
  constructor(private readonly servicio: ControlCurricularService) {}
  @Get('planes/:id/rvoe') versiones(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: JwtUser) {
    return this.servicio.versiones(id, u);
  }
  @Post('planes/:id/rvoe') registrarRvoe(
    @Param('id', ParseIntPipe) id: number,
    @Body() d: RvoeDto,
    @CurrentUser() u: JwtUser,
  ) {
    return this.servicio.registrarRvoe(id, d, u);
  }
  @Get('planes/:id/certificacion') certificacion(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: JwtUser,
  ) {
    return this.servicio.certificacion(id, u);
  }
  @Post('planes/:id/certificacion') guardarCertificacion(
    @Param('id', ParseIntPipe) id: number,
    @Body() d: CertificacionDto,
    @CurrentUser() u: JwtUser,
  ) {
    return this.servicio.guardarCertificacion(id, d, u);
  }
  @Get('planes/:id/resoluciones') @Header('Cache-Control','private, no-store') @Roles('ADMINISTRATIVO','DIRECTOR')
  resoluciones(@Param('id',ParseIntPipe) id:number,@Query() q:PaginacionDto,@CurrentUser() u:JwtUser) {
    return this.servicio.resoluciones(id,q,u);
  }
  @Post('planes/:id/resoluciones') resolucion(
    @Param('id', ParseIntPipe) id: number,
    @Body() d: ResolucionDto,
    @CurrentUser() u: JwtUser,
  ) {
    return this.servicio.registrarResolucion(id, d, u);
  }
  @Patch('planes/:id/resoluciones/:resolucionId/revision')
  @Roles('ADMINISTRATIVO','DIRECTOR')
  @ApiOperation({ summary: 'Validar u observar una resolución documental sin efectos académicos' })
  revisarResolucion(@Param('id', ParseIntPipe) id: number, @Param('resolucionId', ParseIntPipe) resolucionId: number,
    @Body() d: RevisionResolucionDto, @CurrentUser() u: JwtUser) {
    return this.servicio.revisarResolucion(id, resolucionId, d, u);
  }
  @Get('planes/:id/alumnos/:alumnoId/revision')
  @Header('Cache-Control', 'private, no-store')
  @Roles('ADMINISTRATIVO','DIRECTOR')
  @ApiOperation({ summary: 'Consultar la revisión curricular vinculada al expediente' })
  revisionAlumno(@Param('id', ParseIntPipe) id: number, @Param('alumnoId', ParseIntPipe) alumnoId: number, @CurrentUser() u: JwtUser) {
    return this.servicio.revisionAlumno(id, alumnoId, u);
  }
  @Post('planes/:id/alumnos/:alumnoId/revision')
  @Roles('ADMINISTRATIVO','DIRECTOR')
  @ApiOperation({ summary: 'Vincular una revisión conservada mediante autorización documental' })
  vincularRevision(@Param('id', ParseIntPipe) id: number, @Param('alumnoId', ParseIntPipe) alumnoId: number, @Body() d: VincularRevisionDto, @CurrentUser() u: JwtUser) {
    return this.servicio.vincularRevision(id, alumnoId, d, u);
  }
  @Get('mi-avance') @Header('Cache-Control', 'private, no-store') @Roles('ALUMNO') avance(@CurrentUser() u: JwtUser) {
    return this.servicio.avance(u);
  }
  @Get('planteles/:id/exportacion') async exportar(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: JwtUser,
    @Res() res: Response,
  ) {
    const archivo = await this.servicio.exportar(id, u);
    res.setHeader('Cache-Control', 'no-store');
    res.attachment('academico-plantel-' + id + '.xlsx').send(archivo);
  }
  @Get('planteles/:id/resumen') resumen(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: JwtUser) {
    return this.servicio.resumen(id, u);
  }
  @Get('auditoria') @Roles('SUPERADMIN') auditoria(@Query() q: PaginacionDto) {
    return this.servicio.auditoria(q);
  }
}
