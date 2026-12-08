import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { DistribucionService } from './distribucion.service';
import { PaginacionDto } from '../common/paginacion.dto';
import { DistribucionDto } from './distribucion.dto';
import { BadRequestException, Body, Controller, Get, Header, Param, ParseIntPipe, Patch, Post, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';
import { CatalogosAcademicosService } from './catalogos.service';
import { CrearNivelDto, CrearCarreraDto, CrearPeriodoDto, EditarCatalogoDto, EditarPeriodoDto, ListarCatalogosDto } from './catalogos.dto';
@ApiTags('catalogos-academicos') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMINISTRATIVO')
@Controller('academico/catalogos')
export class CatalogosAcademicosController {
  constructor(private readonly service: CatalogosAcademicosService, private readonly distribucion: DistribucionService) {}
  @Get('carreras/:id/distribucion/plantilla')
  @ApiOperation({summary:'Descargar plantilla XLSX de distribución del plan'})
  async plantillaExcel(@Param('id',ParseIntPipe) id:number,@CurrentUser() u:JwtUser,@Res() res:Response){
    const archivo=await this.distribucion.plantillaExcel(id,u);
    res.setHeader('Cache-Control','private, no-store');
    res.attachment('distribucion-plan-'+id+'.xlsx').send(archivo);
  }
  @Post('carreras/:id/distribucion/preview')
  @ApiOperation({summary:'Validar una distribución XLSX sin modificar el plan'})
  @ApiConsumes('multipart/form-data')
  @ApiBody({schema:{type:'object',required:['archivo'],properties:{archivo:{type:'string',format:'binary'}}}})
  @UseInterceptors(FileInterceptor('archivo',{limits:{fileSize:5*1024*1024,files:1,fields:0}}))
  previewExcel(@Param('id',ParseIntPipe) id:number,@UploadedFile() archivo:Express.Multer.File,@CurrentUser() u:JwtUser){
    if(!archivo?.buffer)throw new BadRequestException('Adjunta la plantilla XLSX');
    return this.distribucion.previewExcel(id,archivo.buffer,archivo.originalname,u);
  }
  @Get('carreras/:id/distribucion/historial')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Listar revisiones conservadas de la distribución curricular' })
  historial(@Param('id', ParseIntPipe) id: number, @Query() q: PaginacionDto, @CurrentUser() u: JwtUser) {
    return this.distribucion.historial(id, q, u);
  }
  @Get('carreras/:id/distribucion/historial/:revision')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Consultar una revisión curricular histórica sin modificarla' })
  revision(@Param('id', ParseIntPipe) id: number, @Param('revision', ParseIntPipe) revision: number, @CurrentUser() u: JwtUser) {
    return this.distribucion.revision(id, revision, u);
  }
  @Get('carreras/:id/distribucion')
  plan(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: JwtUser) { return this.distribucion.obtener(id,u); }
  @Patch('carreras/:id/distribucion')
  guardarPlan(@Param('id', ParseIntPipe) id: number, @Body() dto: DistribucionDto, @CurrentUser() u: JwtUser) { return this.distribucion.guardar(id,dto,u); }
  @Get('periodos/:id/materias-previstas')
  previstas(@Param('id', ParseIntPipe) id:number, @CurrentUser() u:JwtUser) { return this.distribucion.previstas(id,u); }
  @Get('niveles') @Roles('ADMINISTRATIVO', 'FINANZAS', 'MAESTRO')
  listarniveles(@Query() q: ListarCatalogosDto, @CurrentUser() u: JwtUser) { return this.service.listar('niveles', q, u); }
  @Get('niveles/:id') @Roles('ADMINISTRATIVO', 'FINANZAS', 'MAESTRO')
  obtenerniveles(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: JwtUser) { return this.service.obtener('niveles', id, u); }
  @Post('niveles') crearniveles(@Body() d: CrearNivelDto, @CurrentUser() u: JwtUser) { return this.service.crear('niveles', d, u); }
  @Patch('niveles/:id') editarniveles(@Param('id', ParseIntPipe) id: number, @Body() d: EditarCatalogoDto, @CurrentUser() u: JwtUser) { return this.service.editar('niveles', id, d, u); }
  @Get('carreras') @Roles('ADMINISTRATIVO', 'FINANZAS', 'MAESTRO')
  listarcarreras(@Query() q: ListarCatalogosDto, @CurrentUser() u: JwtUser) { return this.service.listar('carreras', q, u); }
  @Get('carreras/:id') @Roles('ADMINISTRATIVO', 'FINANZAS', 'MAESTRO')
  obtenercarreras(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: JwtUser) { return this.service.obtener('carreras', id, u); }
  @Post('carreras') crearcarreras(@Body() d: CrearCarreraDto, @CurrentUser() u: JwtUser) { return this.service.crear('carreras', d, u); }
  @Patch('carreras/:id') editarcarreras(@Param('id', ParseIntPipe) id: number, @Body() d: EditarCatalogoDto, @CurrentUser() u: JwtUser) { return this.service.editar('carreras', id, d, u); }
  @Get('periodos') @Roles('ADMINISTRATIVO', 'FINANZAS', 'MAESTRO')
  listarperiodos(@Query() q: ListarCatalogosDto, @CurrentUser() u: JwtUser) { return this.service.listar('periodos', q, u); }
  @Get('periodos/:id') @Roles('ADMINISTRATIVO', 'FINANZAS', 'MAESTRO')
  obtenerperiodos(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: JwtUser) { return this.service.obtener('periodos', id, u); }
  @Post('periodos') crearperiodos(@Body() d: CrearPeriodoDto, @CurrentUser() u: JwtUser) { return this.service.crear('periodos', d, u); }
  @Patch('periodos/:id') editarperiodos(@Param('id', ParseIntPipe) id: number, @Body() d: EditarPeriodoDto, @CurrentUser() u: JwtUser) { return this.service.editar('periodos', id, d, u); }
}
