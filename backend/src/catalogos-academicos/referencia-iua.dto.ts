import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { PaginacionDto } from '../common/paginacion.dto';

export enum CatalogoIua {
  CAMPUS = 'campus',
  CARRERAS = 'carreras',
  ASIGNATURAS = 'asignaturas',
  RVOE = 'rvoe',
  PROGRAMAS = 'programas',
  PROPUESTAS = 'oferta_propuesta',
  INSTITUCIONES = 'instituciones',
  CATALOGOS = 'catalogos',
  INSTRUCCIONES = 'instrucciones',
  NOTAS = 'notas_layout',
}

export class ReferenciaIuaQueryDto extends PaginacionDto {
  @ApiPropertyOptional({ description: 'SHA-256 del lote institucional' })
  @IsOptional() @IsString() @Matches(/^[a-f0-9]{64}$/) lote?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) buscar?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) idCarrera?: number;
}

export class DiagnosticoReferenciaIuaDto {
  @ApiProperty({ description: 'SHA-256 del lote institucional' })
  @IsString() @Matches(/^[a-f0-9]{64}$/) lote!: string;
}
