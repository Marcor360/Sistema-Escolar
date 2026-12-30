import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { JwtUser } from '../common/current-user.decorator';
import { rolesDeSesion } from '../common/portales';
import { Sesion } from '../entities/sesion.entity';
import { LIMITE_INACTIVIDAD_MS, exigeCierreServidorPorInactividad, sesionInactiva } from './sesion-inactividad';
import { SegundoFactorService } from './segundo-factor.service';
import { Usuario } from '../entities/usuario.entity';
import { Alumno } from '../entities/alumno.entity';
import { Docente } from '../entities/docente.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
    @InjectRepository(Alumno) private readonly alumnos: Repository<Alumno>,
    @InjectRepository(Docente) private readonly docentes: Repository<Docente>,
    private readonly segundoFactor: SegundoFactorService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtUser): Promise<JwtUser> {
    const usuario = await this.usuarios.findOne({ where: { id: payload.sub, activo: true } });
    if (!usuario || usuario.activacionPendiente) throw new UnauthorizedException('La cuenta ya no está activa o requiere activación');
    if ((payload.ver ?? 0) !== (usuario.sessionVersion ?? 0)) {
      throw new UnauthorizedException('La sesión fue revocada; inicia sesión de nuevo');
    }
    if (payload.kind !== 'ACCESS' || !payload.sid) throw new UnauthorizedException('Inicia sesión nuevamente');
    let sesion = await this.usuarios.manager.getRepository(Sesion).findOne({ where: { id: payload.sid, usuarioId: usuario.id, revocada: false } });
    if (!sesion || sesion.expiraEn <= new Date() || sesion.version !== (usuario.sessionVersion ?? 0)) throw new UnauthorizedException('La sesión fue revocada');
    if (exigeCierreServidorPorInactividad(sesion.portal) && sesionInactiva(sesion.ultimaActividadEn, new Date())) {
      const ahora = new Date();
      const repo = this.usuarios.manager.getRepository(Sesion);
      const resultado = await repo.createQueryBuilder().update(Sesion).set({ revocada: true })
        .where('id = :sid AND usuario_id = :sub AND revocada = :revocada', { sid: payload.sid, sub: usuario.id, revocada: false })
        .andWhere('(ultima_actividad_en IS NULL OR ultima_actividad_en <= :umbral OR ultima_actividad_en > :ahora)',
          { umbral: new Date(ahora.getTime() - LIMITE_INACTIVIDAD_MS), ahora }).execute();
      if (resultado.affected !== 0) throw new UnauthorizedException('La sesión expiró por inactividad');
      // Un pulso concurrente pudo renovar la fila después de la primera lectura.
      sesion = await repo.findOne({ where: { id: payload.sid, usuarioId: usuario.id, revocada: false } });
      if (!sesion || sesion.expiraEn <= new Date() || sesion.version !== (usuario.sessionVersion ?? 0) ||
          sesionInactiva(sesion.ultimaActividadEn, new Date())) throw new UnauthorizedException('La sesión expiró por inactividad');
    }
    const roles = rolesDeSesion(usuario.roles.map((rol) => rol.clave), sesion.portal);
    if (sesion.portal === 'MOVIL' && !roles.includes('ALUMNO')) throw new UnauthorizedException('La sesión móvil requiere un alumno activo');
    if (roles.includes('ALUMNO')) {
      const alumno = await this.alumnos.findOne({ where: { usuarioId: usuario.id, estatus: 'ACTIVO' } });
      if (!alumno) throw new UnauthorizedException('El expediente de alumno ya no está activo');
    }
    if (roles.includes('MAESTRO')) {
      const docente = await this.docentes.findOne({ where: { usuarioId: usuario.id, estatus: 'ACTIVO' } });
      if (!docente) throw new UnauthorizedException('El expediente de docente ya no está activo');
    }
    if (!usuario.email) throw new UnauthorizedException('La cuenta requiere correo institucional');
    return {
      sub: usuario.id,
      email: usuario.email,
      nombre: usuario.nombreCompleto,
      roles,
      portal: sesion.portal,
      ver: usuario.sessionVersion ?? 0,
      sid: payload.sid, kind: 'ACCESS', passwordChangeRequired: usuario.passwordChangeRequired,
      segundoFactorPendiente: await this.segundoFactor.pendiente(usuario.id, roles),
    };
  }
}
