import { ConsentimientoInstitucionalService } from './consentimiento-institucional.service';
import { SesionesLimpiezaService } from './sesiones-limpieza.service';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Usuario } from '../entities/usuario.entity';
import { PasswordResetToken } from '../entities/password-reset-token.entity';
import { BitacoraActividad } from '../entities/bitacora-actividad.entity';
import { Alumno } from '../entities/alumno.entity';
import { Docente } from '../entities/docente.entity';
import { CorreoAccesoOutboxService } from './correo-acceso-outbox.service';
import { AuthCorreoEventosService } from './auth-correo-eventos.service';
import { AuthService } from './auth.service';
import { ActivacionService } from './activacion.service';
import { SegundoFactorController } from './segundo-factor.controller';
import { SegundoFactorService } from './segundo-factor.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { ConfiguracionModule } from '../configuracion/configuracion.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([Usuario, Alumno, Docente, PasswordResetToken, BitacoraActividad]),
    PassportModule,
    NotificacionesModule,
    ConfiguracionModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'), signOptions: { expiresIn: '15m' },
      }),
    }),
  ],
  providers: [ConsentimientoInstitucionalService, CorreoAccesoOutboxService, AuthCorreoEventosService, SegundoFactorService, AuthService, ActivacionService, JwtStrategy, SesionesLimpiezaService],
  controllers: [AuthController, SegundoFactorController],
  exports: [ConsentimientoInstitucionalService, ActivacionService, CorreoAccesoOutboxService, AuthCorreoEventosService, SegundoFactorService],
})
export class AuthModule {}
