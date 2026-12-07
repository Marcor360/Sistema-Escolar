import { ApiProperty } from '@nestjs/swagger';
import { Equals, IsInt, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';
export class ConciliarIuaDto {
  @ApiProperty() @IsString() @Matches(/^[a-f0-9]{64}$/) lote!:string;
  @ApiProperty() @IsInt() @Min(1) filaCampus!:number;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(20) idNivel!:string;
  @ApiProperty() @IsInt() @Min(1) plantelId!:number;
  @ApiProperty() @IsInt() @Min(1) nivelId!:number;
  @ApiProperty() @IsString() @MinLength(8) @MaxLength(300) evidencia!:string;
  @ApiProperty() @Equals(true) confirmado!:true;
}
