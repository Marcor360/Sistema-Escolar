import { ConciliarIuaDto } from './conciliacion-iua.dto';
import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';
import { PublicarIuaDto } from './publicacion-iua.dto';
import { PublicacionIuaService } from './publicacion-iua.service';
@ApiTags('referencia-iua') @ApiBearerAuth() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('SUPERADMIN')
@Controller('academico/referencia-iua')
export class PublicacionIuaController {
  constructor(private readonly service: PublicacionIuaService) {}
  @Post('conciliar') @ApiOperation({summary:'Vincular explícitamente un campus y nivel oficial con catálogos operativos'})
  conciliar(@Body() dto:ConciliarIuaDto,@CurrentUser() user:JwtUser){return this.service.conciliar(dto,user);}
  @Post('publicar') @ApiOperation({summary:'Publicar un programa de referencia con autorización institucional comprobada'})
  publicar(@Body() dto:PublicarIuaDto,@CurrentUser() user:JwtUser) {return this.service.publicar(dto,user);}
}
