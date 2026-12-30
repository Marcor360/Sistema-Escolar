import { Controller, Get, Header, Param, ParseEnumPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { PaginacionDto } from '../common/paginacion.dto';
import { CatalogoIua, DiagnosticoReferenciaIuaDto, ReferenciaIuaQueryDto } from './referencia-iua.dto';
import { ReferenciaIuaService } from './referencia-iua.service';

@ApiTags('referencia-iua') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('SUPERADMIN')
@Controller('academico/referencia-iua')
export class ReferenciaIuaController {
  constructor(private readonly service: ReferenciaIuaService) {}
  @Get('lotes') @ApiOperation({ summary: 'Listar lotes de referencia institucional' })
  lotes(@Query() q: PaginacionDto) { return this.service.lotes(q); }
  @Get('ofertas') @ApiOperation({summary:'Consultar ofertas originales y estado de conciliación/publicación'})
  ofertas(@Query() q:ReferenciaIuaQueryDto){return this.service.ofertas(q);}
  @Get('diagnostico') @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Diagnosticar el lote IUA, distribución y posibles coincidencias sin escribir registros' })
  diagnostico(@Query() q: DiagnosticoReferenciaIuaDto) { return this.service.diagnostico(q.lote); }
  @Get(':catalogo') @ApiOperation({ summary: 'Consultar catálogo de referencia sin publicar oferta' })
  listar(@Param('catalogo', new ParseEnumPipe(CatalogoIua)) tipo: CatalogoIua, @Query() q: ReferenciaIuaQueryDto) {
    return this.service.listar(tipo, q);
  }
}
