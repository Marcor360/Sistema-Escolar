import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsString, MaxLength, Min, MinLength } from 'class-validator';
import type { TipoDocumento } from '../entities';

export class ListarDocumentosDto {
  @ApiProperty({ type: Number, minimum: 1 }) @Type(() => Number) @IsInt() @Min(1) alumnoId!: number;
}

export class EmitirDocumentoDto {
  @ApiProperty({ type: Number, minimum: 1 }) @IsInt() @Min(1) alumnoId!: number;
  @ApiProperty({ enum: ['CONSTANCIA', 'KARDEX'] }) @IsIn(['CONSTANCIA', 'KARDEX']) tipo!: TipoDocumento;
}

export class CancelarDocumentoDto {
  @ApiProperty({ type: String, minLength: 5, maxLength: 300 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @MinLength(5) @MaxLength(300) motivo!: string;
}
