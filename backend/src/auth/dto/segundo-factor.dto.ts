import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, Matches } from 'class-validator';

/** Seis dígitos de la aplicación o un código de recuperación. */
const CODIGO = /^(\d{6}|[A-Z2-7]{5}-?[A-Z2-7]{5})$/;
const normalizar = ({ value }: { value: unknown }) => typeof value === 'string' ? value.replace(/\s/g, '').toUpperCase() : value;

export class CodigoSegundoFactorDto {
  @Transform(normalizar)
  @Matches(CODIGO, { message: 'Escribe los 6 dígitos de tu aplicación o un código de recuperación' }) codigo!: string;
}

export class VerificarAccesoDto extends CodigoSegundoFactorDto {
  @IsString() @IsNotEmpty() desafio!: string;
  @IsOptional() @IsUUID('4') dispositivoId?: string;
}

export class IniciarSegundoFactorDto {
  @IsString() @IsNotEmpty() password!: string;
}

export class DesactivarSegundoFactorDto extends CodigoSegundoFactorDto {
  @IsString() @IsNotEmpty() password!: string;
}
