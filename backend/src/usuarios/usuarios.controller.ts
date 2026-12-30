import { AsignarCorreoAlumnoDto } from './usuarios.dto';
import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UsuariosService } from './usuarios.service';
import { SegundoFactorService } from '../auth/segundo-factor.service';
import { ActivacionService } from '../auth/activacion.service';
import { ActualizarPersonalDto, ActualizarUsuarioDto, CrearPersonalDto, ListadoUsuariosDto, RestablecerPasswordAdministrativoDto, AsignarRolesPersonalDto, VincularAlumnoPersonalDto } from './usuarios.dto';
import { PaginacionDto } from '../common/paginacion.dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';

@ApiTags('usuarios')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPERADMIN')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly service: UsuariosService, private readonly activacion: ActivacionService, private readonly segundoFactor: SegundoFactorService) {}

  @Post('alumnos/:id/correo-institucional')
  @Roles('ADMINISTRATIVO')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async asignarCorreo(@Param('id', ParseIntPipe) id: number, @Body() dto: AsignarCorreoAlumnoDto, @CurrentUser() actor: JwtUser) {
    const cuenta = await this.service.asignarCorreoAlumno(id, dto, actor);
    await this.activacion.solicitar(cuenta.email);
    return { mensaje: 'Correo asignado. La invitación de activación se ha solicitado.' };
  }

  @Get() listar(@Query() query: PaginacionDto) { return this.service.listar(query); }
  @Get('listado')
  @Roles('ADMINISTRATIVO', 'FINANZAS', 'MAESTRO', 'DIRECTOR')
  listado(@Query() query: ListadoUsuariosDto, @CurrentUser() user: JwtUser) {
    return this.service.listado(query, user);
  }
  @Post('promociones-alumno')
  @Roles('SUPERADMIN', 'DIRECTOR', 'ADMINISTRATIVO')
  @ApiOperation({ summary: 'Vincular una cuenta de personal separada sin modificar el expediente del alumno' })
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async promocionarAlumno(@Body() dto: VincularAlumnoPersonalDto, @CurrentUser() actor: JwtUser) {
    const resultado = await this.service.vincularAlumnoPersonal(dto, actor);
    if (!resultado.email) throw new BadRequestException('La cuenta laboral no tiene correo institucional');
    await this.activacion.solicitar(resultado.email);
    return resultado;
  }

  @Post(':id/restablecer-password')
  @Roles('ADMINISTRATIVO')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Restablecer contraseña con alcance de plantel, sin contraseña anterior; revoca todas las sesiones' })
  restablecerPassword(@Param('id', ParseIntPipe) id: number, @Body() dto: RestablecerPasswordAdministrativoDto, @CurrentUser() user: JwtUser) {
    return this.service.restablecerPasswordAdministrativo(id, dto.nueva, user);
  }

  @Delete(':id/segundo-factor')
  @ApiOperation({ summary: 'Retirar la verificación en dos pasos de quien perdió su teléfono; cierra sus sesiones' })
  restablecerSegundoFactor(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: JwtUser) {
    return this.segundoFactor.restablecer(id, actor);
  }

  @Patch(':id/roles')
  @Roles('SUPERADMIN', 'DIRECTOR', 'ADMINISTRATIVO')
  @ApiOperation({ summary: 'Asignar roles subordinados a personal existente; valida jerarquía, planteles y expediente docente' })
  asignarRolesPersonal(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AsignarRolesPersonalDto,
    @CurrentUser() actor: JwtUser,
  ) {
    return this.service.asignarRolesPersonal(id, dto.roles, actor);
  }

  @Get(':id/personal') detallePersonal(@Param('id', ParseIntPipe) id: number) { return this.service.detallePersonal(id); }
  @Patch(':id/personal') actualizarPersonal(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarPersonalDto, @CurrentUser() user: JwtUser) { return this.service.actualizarPersonal(id, dto, user); }
  @Get(':id') obtener(@Param('id', ParseIntPipe) id: number) { return this.service.obtener(id); }
  @Post()
  @ApiOperation({ summary: 'Crear personal con cuenta pendiente de activación e invitar después de confirmar el alta' })
  async crear(@Body() dto: CrearPersonalDto, @CurrentUser() user: JwtUser) {
    const cuenta = await this.service.crearPersonal(dto, user);
    if (cuenta.email) await this.activacion.solicitar(cuenta.email);
    return cuenta;
  }
  @Patch(':id') actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarUsuarioDto) {
    return this.service.actualizar(id, dto);
  }
  @Delete(':id') desactivar(@Param('id', ParseIntPipe) id: number) { return this.service.desactivar(id); }
}
