import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayMaxSize,
  ArrayMinSize,
  ValidateNested,
  Max,
  IsDateString,
  IsIn,
  IsInt,
  IsString,
  Length,
  Matches,
  Min,
} from 'class-validator';

export class RvoeDto {
  @IsString() @Length(1, 40) @Matches(/\S/) numero!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) desde!: string;
  @IsString() @Length(8, 300) @Matches(/\S/) evidencia!: string;
}
export class ResolucionDto {
  @IsInt() @Min(1) alumnoId!: number;
  @IsInt() @Min(1) materiaId!: number;
  @IsIn(['EQUIVALENCIA', 'REVALIDACION']) tipo!: string;
  @IsString() @Length(1, 80) @Matches(/\S/) folio!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) fecha!: string;
  @IsString() @Length(3, 300) @Matches(/\S/) procedencia!: string;
  @IsString() @Length(3, 300) @Matches(/\S/) autoridadEmisora!: string;
  @IsString() @Length(8, 300) @Matches(/\S/) referenciaDocumental!: string;
}

export class RevisionResolucionDto {
  @IsInt() @Min(0) revision!: number;
  @IsIn(['VALIDADA', 'OBSERVADA']) estado!: 'VALIDADA' | 'OBSERVADA';
  @IsString() @Length(8, 300) @Matches(/\S/) evidencia!: string;
}

export class AsignaturaCertificacionDto {
  @IsString() @Length(1, 20) clave!: string;
  @IsString() @Length(1, 40) idAsignatura!: string;
  @IsString() @Length(1, 40) idTipoAsignatura!: string;
  @IsString() @Matches(/^\d{1,4}(\.\d{1,4})?$/) creditos!: string;
}
export class CertificacionDto {
  @IsInt() @Min(0) revision!: number;
  @IsInt() @Min(0) @Max(8) decimalesPromedio!: number;
  @IsString() @Length(8, 300) evidencia!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => AsignaturaCertificacionDto)
  asignaturas!: AsignaturaCertificacionDto[];
}

export class VincularRevisionDto {
  @IsInt() @Min(1) revision!: number;
  @IsString() @Length(8, 300) @Matches(/\S/) evidencia!: string;
}
