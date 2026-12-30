import { Body, Controller, Get, Header, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, JwtUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { CodigoSegundoFactorDto, DesactivarSegundoFactorDto, IniciarSegundoFactorDto } from './dto/segundo-factor.dto';
import { SegundoFactorService } from './segundo-factor.service';

const LIMITE = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('auth')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('auth/segundo-factor')
export class SegundoFactorController {
  constructor(private readonly service: SegundoFactorService) {}

  @Get()
  @ApiOperation({ summary: 'Estado de la verificación en dos pasos de la cuenta propia' })
  estado(@CurrentUser() user: JwtUser) { return this.service.estado(user); }

  @Post('iniciar')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Generar el secreto para la aplicación de autenticación; exige la contraseña' })
  iniciar(@CurrentUser() user: JwtUser, @Body() dto: IniciarSegundoFactorDto) { return this.service.iniciar(user, dto.password); }

  @Post('activar')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Confirmar el primer código, cerrar las demás sesiones y recibir los códigos de recuperación' })
  activar(@CurrentUser() user: JwtUser, @Body() dto: CodigoSegundoFactorDto) { return this.service.activar(user, dto.codigo); }

  @Post('codigos')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Sustituir los códigos de recuperación' })
  codigos(@CurrentUser() user: JwtUser, @Body() dto: CodigoSegundoFactorDto) { return this.service.regenerarCodigos(user, dto.codigo); }

  @Post('desactivar')
  @HttpCode(200)
  @Throttle(LIMITE)
  @ApiOperation({ summary: 'Desactivar o cambiar de teléfono; exige contraseña y código' })
  desactivar(@CurrentUser() user: JwtUser, @Body() dto: DesactivarSegundoFactorDto) {
    return this.service.desactivar(user, dto.password, dto.codigo);
  }
}
