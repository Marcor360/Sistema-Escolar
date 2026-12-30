import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { OpcionalNoNulo } from '../common/opcional-no-nulo';
import { FORMATO_HORA } from './reglas-horario';

const recortar = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

export class SalonDto {
  @ApiProperty() @IsInt() @Min(1) plantelId!: number;
  @ApiProperty({ maxLength: 60 }) @Transform(recortar) @IsString() @IsNotEmpty() @MaxLength(60) nombre!: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(1) @Max(10000) capacidad?: number | null;
}

export class ActualizarSalonDto {
  @ApiPropertyOptional({ maxLength: 60 })
  @Transform(recortar) @OpcionalNoNulo() @IsString() @IsNotEmpty() @MaxLength(60) nombre?: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(1) @Max(10000) capacidad?: number | null;
  @ApiPropertyOptional() @OpcionalNoNulo() @IsBoolean() activo?: boolean;
}

export class ListarSalonesDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) plantelId!: number;
}

export class ConsultarHorarioDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) grupoId!: number;
}

export class HorarioDto {
  @ApiProperty() @IsInt() @Min(1) grupoMateriaId!: number;
  @ApiProperty({ minimum: 1, maximum: 7, description: '1 = lunes, 7 = domingo' }) @IsInt() @Min(1) @Max(7) diaSemana!: number;
  @ApiProperty({ example: '07:00' }) @Matches(FORMATO_HORA, { message: 'La hora de inicio debe usar el formato HH:MM' }) inicio!: string;
  @ApiProperty({ example: '08:30' }) @Matches(FORMATO_HORA, { message: 'La hora de fin debe usar el formato HH:MM' }) fin!: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @IsInt() @Min(1) salonId?: number | null;
}
