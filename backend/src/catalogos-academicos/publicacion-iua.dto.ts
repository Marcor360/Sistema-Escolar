import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ValidateNested, IsOptional, IsArray, ArrayMaxSize, IsInt, IsString, Matches, MaxLength, Min, MinLength, Equals } from 'class-validator';
class CorrespondenciaMateriaDto {
  @IsInt() @Min(1) idAsignatura!:number;
  @IsInt() @Min(1) materiaId!:number;
}
export class PublicarIuaDto {
  @IsOptional() @IsInt() @Min(1) carreraExistenteId?:number;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @ValidateNested({each:true}) @Type(()=>CorrespondenciaMateriaDto) correspondencias?:CorrespondenciaMateriaDto[];
  @ApiProperty() @IsString() @Matches(/^[a-f0-9]{64}$/) lote!: string;
  @ApiProperty() @IsInt() @Min(1) idCarrera!: number;
  @ApiProperty() @IsInt() @Min(1) plantelId!: number;
  @ApiProperty() @IsInt() @Min(1) nivelId!: number;
  @ApiProperty({ description: 'Referencia documental de autorización del RVOE en este plantel, sin datos personales' })
  @IsString() @MinLength(8) @MaxLength(300) evidencia!: string;
  @ApiProperty() @Equals(true) confirmado!: true;
}
