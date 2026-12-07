import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Matches, MaxLength, Min, MinLength, Equals } from 'class-validator';
export class PublicarIuaDto {
  @ApiProperty() @IsString() @Matches(/^[a-f0-9]{64}$/) lote!: string;
  @ApiProperty() @IsInt() @Min(1) idCarrera!: number;
  @ApiProperty() @IsInt() @Min(1) plantelId!: number;
  @ApiProperty() @IsInt() @Min(1) nivelId!: number;
  @ApiProperty({ description: 'Referencia documental de autorización del RVOE en este plantel, sin datos personales' })
  @IsString() @MinLength(8) @MaxLength(300) evidencia!: string;
  @ApiProperty() @Equals(true) confirmado!: true;
}
