import {
  ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager, Not } from 'typeorm';
import { JwtUser } from '../common/current-user.decorator';
import { compararPassword } from '../common/password-bcrypt';
import { ConfiguracionService } from '../configuracion/configuracion.service';
import { BitacoraActividad } from '../entities/bitacora-actividad.entity';
import { CodigoRecuperacion } from '../entities/codigo-recuperacion.entity';
import { SegundoFactor } from '../entities/segundo-factor.entity';
import { Sesion } from '../entities/sesion.entity';
import { Usuario } from '../entities/usuario.entity';
import { ConfigSegundoFactor } from './segundo-factor-config';
import { base32, generarSecreto, uriTotp, verificarTotp } from './totp';

const MAX_INTENTOS = 5;
const BLOQUEO_MS = 15 * 60_000;
const TOTAL_CODIGOS = 10;
type Resultado = 'VALIDO' | 'INVALIDO' | 'BLOQUEADO';

@Injectable()
export class SegundoFactorService {
  private readonly config: ConfigSegundoFactor;

  constructor(config: ConfigService, private readonly ds: DataSource, private readonly marca: ConfiguracionService) {
    this.config = new ConfigSegundoFactor(config);
  }

  /** Los alumnos no usan verificación en dos pasos. */
  async activo(usuarioId: number, roles: string[], manager: EntityManager = this.ds.manager): Promise<boolean> {
    if (!esPersonal(roles)) return false;
    return manager.getRepository(SegundoFactor).existsBy({ usuarioId, activo: true });
  }

  /** La cuenta tiene un rol obligado y todavía no activa la verificación. */
  async pendiente(usuarioId: number, roles: string[], manager: EntityManager = this.ds.manager): Promise<boolean> {
    return this.obligatorio(roles) && !await this.activo(usuarioId, roles, manager);
  }

  async estado(user: JwtUser) {
    const activo = await this.activo(user.sub, user.roles);
    return {
      disponible: this.config.disponible && esPersonal(user.roles),
      obligatorio: this.obligatorio(user.roles),
      activo,
      codigosRestantes: activo ? await this.ds.getRepository(CodigoRecuperacion).countBy({ usuarioId: user.sub }) : 0,
    };
  }

  /** Prepara un secreto nuevo; no protege la cuenta hasta confirmar un código. */
  async iniciar(user: JwtUser, password: string) {
    this.exigirDisponible();
    if (!esPersonal(user.roles)) throw new ForbiddenException('La verificación en dos pasos es para el personal');
    const { nombreInstitucion } = await this.marca.obtener();
    const secreto = generarSecreto();
    await this.ds.transaction(async (manager) => {
      await this.exigirPassword(manager, user.sub, password);
      const factores = manager.getRepository(SegundoFactor);
      if (await factores.existsBy({ usuarioId: user.sub, activo: true })) {
        throw new ConflictException('La verificación en dos pasos ya está activa');
      }
      await factores.save(factores.create({
        usuarioId: user.sub, secreto: this.config.cifrar(secreto, user.sub),
        activo: false, ultimoPaso: 0, intentos: 0, bloqueadoHasta: null,
      }));
    });
    return { secreto: base32(secreto), uri: uriTotp(secreto, user.email, nombreInstitucion) };
  }

  /** Confirma el primer código, cierra las demás sesiones y entrega los códigos de recuperación. */
  async activar(user: JwtUser, codigo: string) {
    return this.conCodigo(user.sub, codigo, false, async (manager) => {
      await manager.getRepository(SegundoFactor).update({ usuarioId: user.sub }, { activo: true });
      await manager.getRepository(Sesion).update(
        { usuarioId: user.sub, revocada: false, ...(user.sid ? { id: Not(user.sid) } : {}) }, { revocada: true },
      );
      return { codigos: await this.renovarCodigos(manager, user.sub) };
    });
  }

  async regenerarCodigos(user: JwtUser, codigo: string) {
    return this.conCodigo(user.sub, codigo, true, async (manager) => ({
      codigos: await this.renovarCodigos(manager, user.sub),
    }));
  }

  /** También sirve para cambiar de teléfono: si es obligatoria, la cuenta debe activarla de nuevo. */
  async desactivar(user: JwtUser, password: string, codigo: string) {
    return this.conCodigo(user.sub, codigo, true, async (manager) => {
      await this.exigirPassword(manager, user.sub, password);
      await this.borrar(manager, user.sub);
      return { mensaje: 'Verificación en dos pasos desactivada' };
    });
  }

  /** Código del inicio de sesión: aplicación o recuperación. */
  async verificarAcceso(usuarioId: number, codigo: string): Promise<void> {
    await this.conCodigo(usuarioId, codigo, true, async () => undefined);
  }

  /** Para quien perdió el teléfono y sus códigos. Solo SUPERADMIN y nunca sobre su propia cuenta. */
  async restablecer(usuarioId: number, actor: JwtUser) {
    if (!actor.roles.includes('SUPERADMIN')) throw new ForbiddenException('Solo SUPERADMIN puede restablecer la verificación');
    if (usuarioId === actor.sub) throw new ForbiddenException('Desactiva tu propia verificación desde Mi cuenta');
    await this.ds.transaction(async (manager) => {
      const usuario = await this.bloquearUsuario(manager, usuarioId);
      if (!usuario) throw new NotFoundException('Usuario activo no encontrado');
      if (!await manager.getRepository(SegundoFactor).existsBy({ usuarioId })) {
        throw new ConflictException('La cuenta no tiene verificación en dos pasos');
      }
      await this.borrar(manager, usuarioId);
      await manager.getRepository(Usuario).increment({ id: usuarioId }, 'sessionVersion', 1);
      await manager.getRepository(BitacoraActividad).insert({
        usuarioId: actor.sub, metodo: 'DELETE', ruta: '/api/usuarios/:id/segundo-factor',
        entidad: 'Usuario', entidadId: usuarioId, resultado: 'EXITO', statusCode: 200,
      });
    });
    return { mensaje: 'Verificación restablecida. La persona deberá activarla de nuevo.' };
  }

  private obligatorio(roles: string[]) {
    return this.config.rolesObligatorios.some((rol) => roles.includes(rol));
  }

  private exigirDisponible() {
    if (!this.config.disponible) throw new ServiceUnavailableException('La verificación en dos pasos no está configurada');
  }

  /** Consume un código y ejecuta la operación en la misma transacción. El intento fallido sí se guarda. */
  private async conCodigo<T>(
    usuarioId: number, codigo: string, activo: boolean, operacion: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    this.exigirDisponible();
    const resultado = await this.ds.transaction(async (manager) => {
      if (!await this.bloquearUsuario(manager, usuarioId)) throw new UnauthorizedException('La cuenta ya no está activa');
      const verificacion = await this.consumir(manager, usuarioId, codigo, activo);
      return verificacion === 'VALIDO' ? { valor: await operacion(manager) } : { verificacion };
    });
    if ('valor' in resultado) return resultado.valor as T;
    if (resultado.verificacion === 'BLOQUEADO') {
      throw new HttpException('Demasiados intentos. Espera 15 minutos y vuelve a intentarlo.', HttpStatus.TOO_MANY_REQUESTS);
    }
    throw new ForbiddenException('El código no es válido o ya se utilizó');
  }

  private async consumir(manager: EntityManager, usuarioId: number, codigo: string, activo: boolean): Promise<Resultado> {
    const factores = manager.getRepository(SegundoFactor);
    const factor = await factores.findOneBy({ usuarioId, activo });
    if (!factor) throw new ConflictException(activo ? 'La verificación en dos pasos no está activa' : 'Inicia primero la configuración');
    const ahora = new Date();
    if (factor.bloqueadoHasta && factor.bloqueadoHasta > ahora) return 'BLOQUEADO';

    const paso = verificarTotp(this.config.descifrar(factor.secreto, usuarioId), codigo, factor.ultimoPaso, ahora.getTime());
    // Los códigos de recuperación solo existen después de activar.
    const valido = paso !== null || (activo && await this.usarRecuperacion(manager, usuarioId, codigo));
    if (valido) {
      await factores.update({ usuarioId }, { intentos: 0, bloqueadoHasta: null, ...(paso !== null ? { ultimoPaso: paso } : {}) });
      return 'VALIDO';
    }
    const agotado = factor.intentos + 1 >= MAX_INTENTOS;
    await factores.update({ usuarioId }, {
      intentos: agotado ? 0 : factor.intentos + 1,
      bloqueadoHasta: agotado ? new Date(ahora.getTime() + BLOQUEO_MS) : null,
    });
    return agotado ? 'BLOQUEADO' : 'INVALIDO';
  }

  private async usarRecuperacion(manager: EntityManager, usuarioId: number, codigo: string): Promise<boolean> {
    const huella = this.config.huellaRecuperacion(codigo.replace('-', ''), usuarioId);
    const { affected } = await manager.getRepository(CodigoRecuperacion).delete({ usuarioId, huella });
    return affected === 1;
  }

  private async renovarCodigos(manager: EntityManager, usuarioId: number): Promise<string[]> {
    const repo = manager.getRepository(CodigoRecuperacion);
    const codigos = Array.from({ length: TOTAL_CODIGOS }, () => base32(randomBytes(7)).slice(0, 10));
    await repo.delete({ usuarioId });
    await repo.insert(codigos.map((codigo) => ({ usuarioId, huella: this.config.huellaRecuperacion(codigo, usuarioId) })));
    return codigos.map((codigo) => `${codigo.slice(0, 5)}-${codigo.slice(5)}`);
  }

  private async borrar(manager: EntityManager, usuarioId: number) {
    await manager.getRepository(CodigoRecuperacion).delete({ usuarioId });
    await manager.getRepository(SegundoFactor).delete({ usuarioId });
  }

  /** Serializa por cuenta: dos solicitudes simultáneas no pueden usar el mismo código. */
  private bloquearUsuario(manager: EntityManager, id: number) {
    return manager.getRepository(Usuario).findOne({
      where: { id, activo: true }, select: { id: true, passwordHash: true },
      loadEagerRelations: false, lock: { mode: 'pessimistic_write' },
    });
  }

  private async exigirPassword(manager: EntityManager, usuarioId: number, password: string) {
    const usuario = await this.bloquearUsuario(manager, usuarioId);
    if (!usuario || !await compararPassword(password, usuario.passwordHash)) {
      throw new ForbiddenException('La contraseña no es correcta');
    }
  }
}

const esPersonal = (roles: string[]) => roles.some((rol) => rol !== 'ALUMNO');
