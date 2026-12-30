import { DocumentosModule } from './documentos/documentos.module';
import { HorariosModule } from './horarios/horarios.module';
import { TitulacionModule } from './titulacion/titulacion.module';
import { SeguimientoModule } from './seguimiento/seguimiento.module';
import { TemariosModule } from './temarios/temarios.module';
import { RecursamientosModule } from './recursamientos/recursamientos.module';
import { CarteraModule } from './cartera/cartera.module';
import { EliminacionModule } from './eliminacion/eliminacion.module';
import { ImportacionesModule } from './importaciones/importaciones.module';
import { ConductaModule } from './conducta/conducta.module';
import { AnaliticaModule } from './analitica/analitica.module';
import { validarEntorno } from './config/validar-entorno';
import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { typeOrmConfig } from './config/typeorm.config';
import { BitacoraInterceptor } from './common/bitacora.interceptor';
import { BitacoraActividad } from './entities/bitacora-actividad.entity';
import { AuthModule } from './auth/auth.module';
import { LIMITE_POR_CUENTA } from './auth/limite-acceso';
import { UsuariosModule } from './usuarios/usuarios.module';
import { AlumnosModule } from './alumnos/alumnos.module';
import { DocentesModule } from './docentes/docentes.module';
import { AcademicoModule } from './academico/academico.module';
import { ActividadesModule } from './actividades/actividades.module';
import { CalificacionesModule } from './calificaciones/calificaciones.module';
import { CalendarioModule } from './calendario/calendario.module';
import { NotificacionesModule } from './notificaciones/notificaciones.module';
import { FinanzasModule } from './finanzas/finanzas.module';
import { ReportesModule } from './reportes/reportes.module';
import { PlantelesModule } from './planteles/planteles.module';
import { ArchivosModule } from './archivos/archivos.module';
import { ConfiguracionModule } from './configuracion/configuracion.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validarEntorno, ignoreEnvFile: process.env.RUN_DB_INTEGRATION === '1' }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }, LIMITE_POR_CUENTA]),
    TypeOrmModule.forRootAsync({ inject: [ConfigService], useFactory: typeOrmConfig }),
    TypeOrmModule.forFeature([BitacoraActividad]),
    AuthModule, EliminacionModule, SeguimientoModule, TitulacionModule, HorariosModule, DocumentosModule,
    UsuariosModule,
    AlumnosModule,
    DocentesModule,
    AcademicoModule, RecursamientosModule, CarteraModule,
    ActividadesModule, TemariosModule,
    CalificacionesModule,
    CalendarioModule,
    NotificacionesModule,
    FinanzasModule,
    ReportesModule,
    PlantelesModule,
    ArchivosModule,
    ConfiguracionModule,
    HealthModule, ConductaModule, AnaliticaModule, ImportacionesModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: BitacoraInterceptor },
  ],
})
export class AppModule {}
