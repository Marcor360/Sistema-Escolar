import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginacionDto } from '../common/paginacion.dto';
import type { Notificacion } from '../entities/notificacion.entity';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
const limpiar = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
export class DifundirDto {
  @Transform(limpiar) @IsString() @MinLength(1) @MaxLength(150) titulo!: string;
  @Transform(limpiar) @IsString() @MinLength(1) @MaxLength(600) mensaje!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsInt({ each: true }) @Min(1, { each: true }) usuarioIds?: number[];
  @IsOptional() @IsIn(['ALUMNO', 'MAESTRO', 'ADMINISTRATIVO', 'FINANZAS']) rol?: string;
}

export class ListarAvisosDto extends PaginacionDto {
  @ApiPropertyOptional({ enum: ['TODAS', 'NO_LEIDAS', 'LEIDAS'] })
  @IsOptional() @IsIn(['TODAS', 'NO_LEIDAS', 'LEIDAS']) estado?: 'TODAS' | 'NO_LEIDAS' | 'LEIDAS';

  @ApiPropertyOptional({ enum: ['GENERAL', 'ACADEMICA', 'FINANCIERA'] })
  @IsOptional() @IsIn(['GENERAL', 'ACADEMICA', 'FINANCIERA']) tipo?: Notificacion['tipo'];
}
