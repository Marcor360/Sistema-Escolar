import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresOperacion } from '../common/api-operacion';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import { ActualizarSalonDto, ConsultarHorarioDto, HorarioDto, ListarSalonesDto, SalonDto } from './horarios.dto';
import { HorariosService } from './horarios.service';

@ApiErroresOperacion() @ApiTags('horarios')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('horarios')
export class HorariosController {
  constructor(private readonly service: HorariosService) {}

  @ApiOperation({ summary: 'Horario semanal propio del docente o alumno en el ciclo vigente' })
  @Get('mio') @Roles('MAESTRO', 'ALUMNO')
  propio(@CurrentUser() user: JwtUser) { return this.service.consultarPropio(user); }

  @Get('salones') @Roles('ADMINISTRATIVO')
  salones(@Query() query: ListarSalonesDto, @CurrentUser() user: JwtUser) { return this.service.listarSalones(query.plantelId, user); }
  @Post('salones') @Roles('ADMINISTRATIVO')
  crearSalon(@Body() dto: SalonDto, @CurrentUser() user: JwtUser) { return this.service.crearSalon(dto, user); }
  @Patch('salones/:id') @Roles('ADMINISTRATIVO')
  actualizarSalon(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarSalonDto, @CurrentUser() user: JwtUser) {
    return this.service.actualizarSalon(id, dto, user);
  }

  @Get() @Roles('ADMINISTRATIVO')
  consultar(@Query() query: ConsultarHorarioDto, @CurrentUser() user: JwtUser) { return this.service.consultarGrupo(query.grupoId, user); }
  @ApiOperation({ summary: 'Agregar sesión semanal; rechaza choques de grupo, docente o salón en el ciclo' })
  @Post() @Roles('ADMINISTRATIVO')
  crear(@Body() dto: HorarioDto, @CurrentUser() user: JwtUser) { return this.service.guardar(dto, user); }
  @Put(':id') @Roles('ADMINISTRATIVO')
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: HorarioDto, @CurrentUser() user: JwtUser) {
    return this.service.guardar(dto, user, id);
  }
  @Delete(':id') @Roles('ADMINISTRATIVO')
  eliminar(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: JwtUser) { return this.service.eliminar(id, user); }
}
