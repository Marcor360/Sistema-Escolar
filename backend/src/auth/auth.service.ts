import { dispositivoSesion } from './dispositivo-sesion';
import { compararPassword, HASH_SIN_CUENTA, hashPasswordNueva } from '../common/password-bcrypt';
import { BadRequestException, ForbiddenException, Injectable, Logger, Optional, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { createHash, randomUUID } from 'crypto';
import { Sesion } from '../entities/sesion.entity';
import { DispositivoAcceso } from '../entities/dispositivo-acceso.entity';
import { LIMITE_INACTIVIDAD_MS, exigeCierreServidorPorInactividad, sesionInactiva, instanteActividad } from './sesion-inactividad';
import { Alumno } from '../entities/alumno.entity';
import { Docente } from '../entities/docente.entity';
import { Usuario } from '../entities/usuario.entity';
import { PasswordResetToken } from '../entities/password-reset-token.entity';
import { BitacoraActividad } from '../entities/bitacora-actividad.entity';
import { CorreoAccesoOutboxService } from './correo-acceso-outbox.service';
import { AuthCorreoEventosService } from './auth-correo-eventos.service';
import { JwtUser } from '../common/current-user.decorator';
import { SegundoFactorService } from './segundo-factor.service';
import { MENSAJES_PORTAL, Portal, ROLES_POR_PORTAL, rolesDeSesion } from '../common/portales';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  constructor(
    @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
    @InjectRepository(PasswordResetToken) private readonly tokens: Repository<PasswordResetToken>,
    @InjectRepository(BitacoraActividad) private readonly bitacora: Repository<BitacoraActividad>,
    private readonly jwt: JwtService,
    private readonly outbox: CorreoAccesoOutboxService,
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly segundoFactor: SegundoFactorService,
    @Optional() private readonly avisos?: AuthCorreoEventosService,
  ) {}

  async login(email: string, password: string, portal: Portal = 'WEB', ip?: string, agente?:string, alumnoWeb = false, dispositivoId?: string) {
    const usuario = await this.usuarios.findOne({
      where: { email, activo: true },
      select: { id: true, email: true, passwordHash: true, nombre: true, segundoNombre: true, apellidoPaterno: true, apellidoMaterno: true, sessionVersion: true, passwordChangeRequired: true, activacionPendiente: true },
    });
    const coincide = await compararPassword(password, usuario?.passwordHash ?? HASH_SIN_CUENTA);
    if (!usuario || !coincide) {
      await this.registrarLoginFallido(usuario?.id ?? null, 'FALLIDO', ip);
      throw new UnauthorizedException('Credenciales inválidas');
    }
    if (usuario.activacionPendiente) throw new UnauthorizedException('La cuenta necesita activación antes de iniciar sesión');
    const roles = usuario.roles.map((r) => r.clave);
    if (alumnoWeb ? portal !== 'WEB' || !roles.includes('ALUMNO') : !roles.some((rol) => (ROLES_POR_PORTAL[portal] as string[]).includes(rol))) {
      await this.registrarLoginFallido(usuario.id, 'PORTAL_RECHAZADO', ip);
      throw new ForbiddenException(alumnoWeb ? MENSAJES_PORTAL.MOVIL : MENSAJES_PORTAL[portal]);
    }
    const rolesSesion = rolesDeSesion(roles, portal);
    await this.validarExpediente(usuario.id, rolesSesion);
    if (await this.segundoFactor.activo(usuario.id, rolesSesion)) {
      const desafio = this.jwt.sign({ sub: usuario.id, kind: 'SEGUNDO_FACTOR', portal, ver: usuario.sessionVersion ?? 0 }, { expiresIn: '5m' });
      return { segundoFactorRequerido: true as const, desafio };
    }
    return this.abrirSesion(usuario, portal, agente, dispositivoId);
  }

  /** Segundo paso: el desafío prueba la contraseña y el código prueba el teléfono. */
  async verificarSegundoFactor(desafio: string, codigo: string, portal: Portal, ip?: string, agente?: string, dispositivoId?: string) {
    const vencido = () => new UnauthorizedException('La verificación venció. Escribe de nuevo tu contraseña.');
    let payload: { sub: number; kind: string; portal: Portal; ver: number };
    try { payload = this.jwt.verify(desafio); } catch { throw vencido(); }
    if (payload.kind !== 'SEGUNDO_FACTOR' || payload.portal !== portal) throw vencido();
    try {
      await this.segundoFactor.verificarAcceso(payload.sub, codigo);
    } catch (error) {
      await this.registrarLoginFallido(payload.sub, 'SEGUNDO_FACTOR', ip);
      throw error;
    }
    const usuario = await this.usuarios.findOne({ where: { id: payload.sub, activo: true } });
    if (!usuario || (usuario.sessionVersion ?? 0) !== payload.ver) throw vencido();
    await this.validarExpediente(usuario.id, rolesDeSesion(usuario.roles.map((r) => r.clave), portal));
    return this.abrirSesion(usuario, portal, agente, dispositivoId);
  }

  private async abrirSesion(usuario: Usuario, portal: Portal, agente?: string, dispositivoId?: string) {
    const sesiones = this.dataSource.getRepository(Sesion);
    const sesion = sesiones.create({ id: randomUUID(), usuarioId: usuario.id, portal, dispositivo:dispositivoSesion(agente,portal),
      version: usuario.sessionVersion ?? 0, expiraEn: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      ultimaActividadEn: instanteActividad(), revocada: false });
    const resultado = await this.emitir(usuario, sesion);
    const avisos = this.avisos;
    if (dispositivoId && avisos) {
      const huella = createHash('sha256')
        .update(`${usuario.id}:${portal}:${dispositivoId.toLowerCase()}`).digest('hex');
      try {
        await this.dataSource.transaction(async (manager) => {
          // Serializar los primeros accesos de esta cuenta, incluso entre instancias de la API.
          await manager.getRepository(Usuario).findOneOrFail({
            where: { id: usuario.id }, select: { id: true }, loadEagerRelations: false,
            lock: { mode: 'pessimistic_write' },
          });
          const dispositivos = manager.getRepository(DispositivoAcceso);
          const conocido = await dispositivos.existsBy({ usuarioId: usuario.id, huella });
          await manager.getRepository(Sesion).save(sesion);
          if (!conocido) {
            await dispositivos.insert({ usuarioId: usuario.id, huella, primerEventoId: sesion.id });
            await avisos.encolarEnTransaccion(manager, usuario.id, 'INGRESO', sesion.id);
          }
        });
        return resultado;
      } catch {
        // La transacción revierte el reconocimiento si falla la cola. El próximo acceso puede reintentarlo.
        this.logger.warn('No se pudo registrar el aviso de acceso desde un dispositivo nuevo');
      }
    }
    await sesiones.save(sesion);
    return resultado;
  }

  private async emitir(usuario: Usuario, sesion: Sesion, manager = this.dataSource.manager) {
    if (!usuario.email || usuario.activacionPendiente) throw new UnauthorizedException('La cuenta requiere correo institucional y activación');
    const roles = rolesDeSesion(usuario.roles.map((r) => r.clave), sesion.portal);
    const payload: JwtUser = { sub: usuario.id, email: usuario.email, nombre: usuario.nombreCompleto,
      roles, ver: usuario.sessionVersion ?? 0, sid: sesion.id, kind: 'ACCESS', passwordChangeRequired: usuario.passwordChangeRequired,
      segundoFactorPendiente: await this.segundoFactor.pendiente(usuario.id, roles, manager) };
    const refreshToken = this.jwt.sign({ sub: usuario.id, sid: sesion.id, portal: sesion.portal,
      ver: sesion.version, kind: 'REFRESH', jti: randomUUID() }, { expiresIn: Math.max(1, Math.floor((sesion.expiraEn.getTime() - Date.now()) / 1000)) });
    sesion.refreshHash = this.hashToken(refreshToken);
    return { accessToken: this.jwt.sign(payload, { expiresIn: '15m' }), refreshToken, usuario: payload };
  }

  private async validarExpediente(usuarioId: number, roles: string[], manager = this.dataSource.manager) {
    for (const [rol, entidad] of [['ALUMNO', Alumno], ['MAESTRO', Docente]] as const) {
      if (roles.includes(rol) && !await manager.getRepository(entidad).findOne({ where: { usuarioId, estatus: 'ACTIVO' } })) {
        throw new UnauthorizedException('El expediente ya no está activo');
      }
    }
  }

  async refresh(token: string, portal: Portal) {
    let payload: { sid: string; sub: number; kind: string; portal: Portal };
    try { payload = this.jwt.verify(token); } catch { throw new UnauthorizedException('Refresh inválido o expirado'); }
    if (payload.kind !== 'REFRESH' || payload.portal !== portal || !payload.sid) throw new UnauthorizedException('Refresh inválido');
    // Un token anterior revoca la sesión. La revocación se confirma antes de devolver 401.
    const resultado = await this.dataSource.transaction(async (manager) => {
      const sesiones = manager.getRepository(Sesion);
      const sesion = await sesiones.findOne({ where: { id: payload.sid, usuarioId: payload.sub }, lock: { mode: 'pessimistic_write' } });
      if (!sesion || sesion.portal !== portal || sesion.revocada || sesion.expiraEn <= new Date()) return null;
      if (exigeCierreServidorPorInactividad(sesion.portal) && sesionInactiva(sesion.ultimaActividadEn, new Date())) {
        sesion.revocada = true;
        await sesiones.save(sesion);
        return null;
      }
      if (sesion.refreshHash !== this.hashToken(token)) {
        sesion.revocada = true; await sesiones.save(sesion); return null;
      }
      const usuario = await manager.getRepository(Usuario).findOne({ where: { id: payload.sub, activo: true } });
      if (!usuario || usuario.activacionPendiente || sesion.version !== usuario.sessionVersion) return null;
      const roles = usuario.roles.map((r) => r.clave);
      if (!(portal === 'WEB' && roles.includes('ALUMNO')) && !roles.some((r) => (ROLES_POR_PORTAL[portal] as string[]).includes(r))) return null;
      await this.validarExpediente(usuario.id, rolesDeSesion(roles, portal), manager);
      const tokens = await this.emitir(usuario, sesion, manager);
      await sesiones.save(sesion);
      return tokens;
    });
    if (!resultado) throw new UnauthorizedException('La sesión ya no está activa');
    return resultado;
  }

  /** Esta ruta se invoca únicamente tras interacción del usuario, nunca en refresh ni polling. */
  async registrarActividad(user: JwtUser) {
    if (!user.sid) throw new UnauthorizedException('Sesión inválida');
    const ahora = instanteActividad();
    const consulta = this.dataSource.getRepository(Sesion)
      .createQueryBuilder()
      .update(Sesion)
      .set({ ultimaActividadEn: ahora })
      .where('id = :sid AND usuario_id = :sub AND revocada = :revocada', {
        sid: user.sid, sub: user.sub, revocada: false,
      })
      .andWhere('expira_en > :ahora AND version = :version', { ahora, version: user.ver ?? 0 });
    if (exigeCierreServidorPorInactividad(user.portal)) {
      consulta.andWhere('ultima_actividad_en > :umbral AND ultima_actividad_en <= :ahora', {
        umbral: new Date(ahora.getTime() - LIMITE_INACTIVIDAD_MS), ahora,
      });
    }
    const actualizado = await consulta.execute();
    if (actualizado.affected !== 1) throw new UnauthorizedException('La sesión expiró por inactividad');
    return { mensaje: 'Actividad registrada' };
  }

  async me(user: JwtUser) {
    const usuario = await this.usuarios.findOne({ where: { id: user.sub } });
    if (!usuario) throw new UnauthorizedException();
    return {
      id: usuario.id,
      // Incluye sesiones vencidas o cerradas de cualquier portal.
      accesoPrevio: await this.dataSource.getRepository(Sesion).exists({
        where: { usuarioId: user.sub, ...(user.sid ? { id: Not(user.sid) } : {}) },
      }),
      email: usuario.email,
      nombre: usuario.nombre,
      apellidoPaterno: usuario.apellidoPaterno,
      apellidoMaterno: usuario.apellidoMaterno,
      nombreCompleto: usuario.nombreCompleto,
      telefono: usuario.telefono,
      activo: usuario.activo,
      passwordChangeRequired: usuario.passwordChangeRequired,
      segundoFactorPendiente: user.segundoFactorPendiente ?? false,
      roles: usuario.roles.filter((rol) => user.portal !== 'MOVIL' || rol.clave === 'ALUMNO').map((rol) => ({ id: rol.id, clave: rol.clave, nombre: rol.nombre })),
    };
  }

  /** Revoca el dispositivo actual; la versión global se conserva para tokens anteriores. */
  async logout(user: JwtUser) {
    if (user.sid) {
      await this.dataSource.getRepository(Sesion).update({ id: user.sid, usuarioId: user.sub }, { revocada: true });
      return { mensaje: 'Sesión cerrada' };
    }
    const resultado = await this.usuarios.increment(
      { id: user.sub, activo: true, sessionVersion: user.ver ?? 0 },
      'sessionVersion',
      1,
    );
    if (resultado.affected !== 1) throw new UnauthorizedException('La sesión ya no está activa');
    return { mensaje: 'Sesión cerrada' };
  }

  /** Cambio de contraseña del propio usuario: exige la contraseña actual. */
  async cambiarPassword(usuarioId: number, actual: string, nueva: string) {
    await this.dataSource.transaction(async (manager) => {
      const usuarios = manager.getRepository(Usuario);
      const usuario = await usuarios.findOne({
        where: { id: usuarioId, activo: true }, select: { id: true, passwordHash: true, sessionVersion: true },
        loadEagerRelations: false, lock: { mode: 'pessimistic_write' },
      });
      if (!usuario || !(await compararPassword(actual, usuario.passwordHash))) {
        throw new UnauthorizedException('La contraseña actual no es correcta');
      }
      if (actual === nueva) throw new BadRequestException('Elige una contraseña distinta de la temporal');
      const actualizado = await usuarios.update({ id: usuario.id, activo: true, sessionVersion: usuario.sessionVersion }, {
        passwordHash: await hashPasswordNueva(nueva), passwordChangeRequired: false,
        sessionVersion: () => 'COALESCE(session_version, 0) + 1',
      });
      if (actualizado.affected !== 1) throw new UnauthorizedException('La cuenta ya no está activa');
      await manager.getRepository(PasswordResetToken).update(
        { usuarioId, usado: false }, { usado: true },
      );
      await this.avisos?.encolarEnTransaccion(manager, usuarioId, 'CAMBIO_PASSWORD');
    });
    return { mensaje: 'Contraseña actualizada' };
  }

  /** Respuesta genérica tras el commit de una solicitud; SMTP se procesa fuera del HTTP. */
  async forgotPassword(email: string) {
    await this.outbox.solicitar(email, 'RECUPERACION');
    return { mensaje: 'Solicitud recibida. Si la cuenta existe y el correo está disponible, recibirás instrucciones. Si no llegan, contacta a Control escolar.' };
  }

  async resetPassword(token: string, password: string) {
    const registro = await this.tokens.findOne({ where: { token: this.hashToken(token), usado: false } });
    if (!registro || registro.expiraEn < new Date()) {
      throw new BadRequestException('El código no es válido, ya se utilizó o venció. Revisa que sea el de recuperación o solicita otro.');
    }
    await this.dataSource.transaction(async (manager) => {
      // Mismo orden de bloqueo que cambio de contraseña: usuario antes de tokens.
      const usuarios = manager.getRepository(Usuario);
      const usuario = await usuarios.findOne({
        where: { id: registro.usuarioId, activo: true }, select: { id: true, activacionPendiente: true }, lock: { mode: 'pessimistic_write' },
      });
      if (!usuario) throw new UnauthorizedException('La cuenta ya no está activa');
      if (usuario.activacionPendiente) throw new UnauthorizedException('Activa primero la cuenta');
      const tokens = manager.getRepository(PasswordResetToken);
      const consumo = await tokens.createQueryBuilder()
        .update(PasswordResetToken)
        .set({ usado: true })
        .where('id = :id AND usado = :usado AND expiraEn > :ahora', {
          id: registro.id, usado: false, ahora: new Date(),
        })
        .execute();
      if (consumo.affected !== 1) throw new BadRequestException('El código no es válido, ya se utilizó o venció. Revisa que sea el de recuperación o solicita otro.');

      const actualizado = await usuarios.update({ id: usuario.id, activo: true }, {
        passwordHash: await hashPasswordNueva(password), passwordChangeRequired: false,
        sessionVersion: () => 'COALESCE(session_version, 0) + 1',
      });
      if (actualizado.affected !== 1) throw new UnauthorizedException('La cuenta ya no está activa');
      await tokens.update({ usuarioId: registro.usuarioId, usado: false }, { usado: true });
      await this.avisos?.encolarEnTransaccion(manager, registro.usuarioId, 'RECUPERACION_EXITOSA');
    });
    return { mensaje: 'Contraseña actualizada' };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /** La bitácora nunca debe tumbar el login (mismo criterio que BitacoraInterceptor). */
  private async registrarLoginFallido(
    usuarioId: number | null,
    motivo: 'FALLIDO' | 'PORTAL_RECHAZADO' | 'SEGUNDO_FACTOR',
    ip?: string,
  ) {
    await this.bitacora
      .insert({ usuarioId, metodo: 'POST', ruta: `auth/login:${motivo}`, ip: ip ?? null })
      .catch((): undefined => undefined);
  }
}
