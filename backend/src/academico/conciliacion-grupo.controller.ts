import { Body, Controller, Get, Header, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, Equals, IsArray, IsInt, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { ConciliacionGrupoService } from './conciliacion-grupo.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';

export class ConciliarGrupoVacioDto {
  @ApiProperty() @IsInt() @Min(1) revision!: number;
  @ApiProperty({ type: [Number] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true }) materiaIds!: number[];
  @ApiProperty() @Equals(true) confirmado!: boolean;
  @ApiProperty() @IsString() @MinLength(8) @MaxLength(300) evidencia!: string;
}

@ApiTags('academico') @ApiBearerAuth()
@Controller('academico/grupos/:id/conciliacion-materias')
@UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMINISTRATIVO')
export class ConciliacionGrupoController {
  constructor(private readonly servicio: ConciliacionGrupoService) {}
  @Get() @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Previsualizar materias obligatorias de un grupo regular vacío' })
  preview(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: JwtUser) {
    return this.servicio.preview(id, u);
  }
  @Post()
  @ApiOperation({ summary: 'Confirmar la conciliación documentada sin cambiar inscripciones o cargos' })
  confirmar(@Param('id', ParseIntPipe) id: number, @Body() d: ConciliarGrupoVacioDto, @CurrentUser() u: JwtUser) {
    return this.servicio.confirmar(id, d, u);
  }
}
