import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

class MateriaCurricularDto {
  @IsInt() @Min(1) materiaId!: number;
  @IsInt() @Min(1) periodo!: number;
  @IsIn(['OBLIGATORIA', 'OPTATIVA']) tipo!: 'OBLIGATORIA' | 'OPTATIVA';
  @IsNumber() @Min(0) creditos!: number;
  @IsNumber() @Min(0) horas!: number;
  @IsArray() @ArrayUnique() @IsInt({ each: true }) requisitos!: number[];
}
export class DistribucionDto {
  @IsInt() @Min(0) revision!: number;
  @IsInt() @Min(1) @Max(1000) duracion!: number;
  @IsString() @Length(1, 80) modalidad!: string;
  @IsIn(['ANUAL', 'SEMESTRAL', 'CUATRIMESTRAL']) periodicidad!: string;
  @IsString() @Length(1, 300) fuente!: string;
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => MateriaCurricularDto)
  materias!: MateriaCurricularDto[];
}
