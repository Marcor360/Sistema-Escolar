import { GrupoMateria } from '../entities/grupo-materia.entity';
import { UsuarioVinculoPersona } from '../entities/usuario-vinculo-persona.entity';
import { VincularAlumnoPersonalDto } from './usuarios.dto';
import { esConflictoUnico } from '../academico/conflictos';
import { AsignarCorreoAlumnoDto } from './usuarios.dto';
import { randomBytes } from 'crypto';
import { hashPasswordNueva } from '../common/password-bcrypt';
import { esMaestroRestringido } from '../common/politica-acceso';
import { validarCambioRolesPersonal } from '../common/jerarquia-roles';
import { ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository, SelectQueryBuilder } from 'typeorm';
import { Usuario } from '../entities/usuario.entity';
import { proveedorCorreoPredeterminado } from '../common/proveedor-correo';
import { Rol } from '../entities/rol.entity';
import { ActualizarPersonalDto, ActualizarUsuarioDto, CrearUsuarioDto, CrearPersonalDto } from './usuarios.dto';
import { RolClave } from '../common/roles.decorator';
import { Plantel } from '../entities/plantel.entity';
import { Alumno } from '../entities/alumno.entity';
import { Docente } from '../entities/docente.entity';
import { UsuarioPlantel } from '../entities/usuario-plantel.entity';
import { PasswordResetToken } from '../entities/password-reset-token.entity';
import { ActivacionToken } from '../entities/activacion-token.entity';
import { BitacoraActividad } from '../entities/bitacora-actividad.entity';
import { HistorialRolesUsuario } from '../entities/historial-roles-usuario.entity';
import { JwtUser } from '../common/current-user.decorator';
import { AuthCorreoEventosService } from '../auth/auth-correo-eventos.service';
import { ScopeService } from '../planteles/scope.service';
import { ListadoUsuariosDto } from './usuarios.dto';
import { PaginacionDto } from '../common/paginacion.dto';

type UsuarioPublico = Pick<
  Usuario, 'id' | 'email' | 'nombre' | 'segundoNombre' | 'apellidoPaterno' | 'apellidoMaterno' | 'telefono' | 'activo' | 'roles' | 'nombreCompleto' | 'correoProveedor'
>;

@Injectable()
export class UsuariosService {
  constructor(
    @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
    @InjectRepository(Rol) private readonly roles: Repository<Rol>,
    @InjectRepository(Alumno) private readonly alumnos: Repository<Alumno>,
    @InjectRepository(Docente) private readonly docentes: Repository<Docente>,
    @InjectRepository(UsuarioPlantel) private readonly asignaciones: Repository<UsuarioPlantel>,
    private readonly scope: ScopeService,
    @Optional() private readonly avisos?: AuthCorreoEventosService,
  ) {}

  /** Solo administradores del plantel y superadministradores pueden restablecer credenciales. */
  async restablecerPasswordAdministrativo(id: number, nueva: string, actor: JwtUser) {
    if (!actor.roles.includes('SUPERADMIN') && !actor.roles.includes('ADMINISTRATIVO')) {
      throw new ForbiddenException('No tienes permiso para restablecer contraseñas');
    }
    if (id === actor.sub) throw new ForbiddenException('Utiliza el cambio de contraseña de tu propia cuenta');
    const passwordHash = await hashPasswordNueva(nueva);
    return this.usuarios.manager.transaction(async (manager) => {
      const usuarios = manager.getRepository(Usuario);
      const usuario = await usuarios.findOne({ where: { id, activo: true }, lock: { mode: 'pessimistic_write' } });
      if (!usuario) throw new NotFoundException('Usuario activo no encontrado');
      const claves = usuario.roles.map((rol) => rol.clave);
      if (usuario.activacionPendiente && !actor.roles.includes('SUPERADMIN')) throw new ConflictException('La cuenta requiere activación antes de restablecer la contraseña');
      if (!actor.roles.includes('SUPERADMIN')) {
        if (claves.some((rol) => rol !== 'ALUMNO' && rol !== 'MAESTRO')) {
          throw new ForbiddenException('Solo puedes restablecer cuentas de alumnos y docentes');
        }
        const permitidos = await this.scope.plantelesDe(actor, manager);
        if (!permitidos?.length) throw new ForbiddenException('No tienes planteles autorizados');
        const alumno = await manager.getRepository(Alumno).findOne({ where: { usuarioId: id } });
        const docente = await manager.getRepository(Docente).findOne({ where: { usuarioId: id } });
        const asignaciones = docente ? await manager.getRepository(UsuarioPlantel).find({ where: { usuarioId: id, activo: true } }) : [];
        const plantelesDestino = [
          ...(alumno ? [alumno.plantelId] : []),
          ...asignaciones.map((asignacion) => asignacion.plantelId),
        ];
        if (!plantelesDestino.length || plantelesDestino.some((plantelId) => !permitidos.includes(plantelId))) {
          throw new ForbiddenException('La cuenta está fuera de tus planteles autorizados');
        }
      }
      if (!usuario.email) throw new ConflictException('Asigna primero el correo institucional desde Usuarios');
      usuario.passwordHash = passwordHash;
      usuario.activacionPendiente = false;
      usuario.passwordChangeRequired = true;
      usuario.sessionVersion = (usuario.sessionVersion ?? 0) + 1;
      await usuarios.save(usuario);
      await manager.getRepository(PasswordResetToken).update({ usuarioId: id, usado: false }, { usado: true });
      await manager.getRepository(ActivacionToken).update({ usuarioId: id, usado: false }, { usado: true });
      await this.avisos?.encolarEnTransaccion(manager, id, 'CAMBIO_PASSWORD');
      await manager.getRepository(BitacoraActividad).insert({ usuarioId: actor.sub, metodo: 'POST', ruta: '/api/usuarios/:id/restablecer-password', entidad: 'Usuario', entidadId: id, resultado: 'EXITO', statusCode: 201 });
      return { mensaje: 'Contraseña restablecida. El usuario deberá cambiarla al iniciar sesión.' };
    });
  }

  async asignarCorreoAlumno(alumnoId: number, dto: AsignarCorreoAlumnoDto, actor: JwtUser) {
    if (!actor.roles.some(r => ['ADMINISTRATIVO', 'SUPERADMIN'].includes(r))) throw new ForbiddenException('Solo Control Escolar asigna el correo institucional');
    try {
      return await this.usuarios.manager.transaction(async m => {
        const alumno = await m.getRepository(Alumno).findOne({ where: { id: alumnoId }, lock: { mode: 'pessimistic_write' } });
        if (!alumno) throw new NotFoundException('Alumno no encontrado');
        await this.scope.validarGestion(actor, alumno.plantelId, m);
        const repo = m.getRepository(Usuario);
        const usuario = await repo.findOneOrFail({ where: { id: alumno.usuarioId }, lock: { mode: 'pessimistic_write' } });
        if (alumno.estatus !== 'ACTIVO' || !usuario.activo || !usuario.roles.some(r => r.clave === 'ALUMNO')) throw new ConflictException('El expediente no está activo');
        if (usuario.email) {
          if (usuario.email === dto.email && usuario.correoProveedor === dto.correoProveedor && usuario.activacionPendiente) return { email: usuario.email };
          throw new ConflictException('El alumno ya tiene correo institucional; no se sustituye desde esta acción');
        }
        if (await repo.findOne({ where: { email: dto.email }, withDeleted: true })) throw new ConflictException('El correo ya está registrado');
        await repo.update(usuario.id, { email: dto.email, correoProveedor: dto.correoProveedor, activacionPendiente: true,
          sessionVersion: () => 'COALESCE(session_version, 0) + 1' });
        await m.getRepository(BitacoraActividad).insert({ usuarioId: actor.sub, metodo: 'POST', ruta: '/api/usuarios/alumnos/:id/correo-institucional', entidad: 'Usuario', entidadId: usuario.id, resultado: 'EXITO', statusCode: 201 });
        return { email: dto.email };
      });
    } catch (e) { if (esConflictoUnico(e)) throw new ConflictException('El correo ya está registrado'); throw e; }
  }

  async listar(query: PaginacionDto) {
    const pagina = query.pagina || 1;
    const porPagina = Math.min(query.porPagina || 10, 100);
    const [usuarios, total] = await this.usuarios.findAndCount({
      order: { id: 'DESC' }, skip: (pagina - 1) * porPagina, take: porPagina,
    });
    return { datos: usuarios.map((usuario) => this.proyectar(usuario)), total, pagina, porPagina };
  }

  async listado(query: ListadoUsuariosDto, user: JwtUser) {
    if (query.activacionPendiente === 'true' && !user.roles.some(r => ['ADMINISTRATIVO', 'SUPERADMIN'].includes(r)))
      throw new ForbiddenException('Solo Control Escolar puede consultar activaciones pendientes');
    const pagina = query.pagina || 1;
    const porPagina = Math.min(query.porPagina || 10, 100);
    const maestroPuro = esMaestroRestringido(user);
    if (maestroPuro && query.tipo !== 'ALUMNO') {
      throw new ForbiddenException('Un maestro solo puede consultar alumnos de sus grupos');
    }
    if (query.tipo === 'ALUMNO') return this.listarAlumnos(query, user, maestroPuro, pagina, porPagina);
    if (query.tipo === 'DOCENTE') return this.listarDocentes(query, user, pagina, porPagina);
    if (query.tipo === 'PERSONAL' && !user.roles.some((rol) =>
      ['SUPERADMIN', 'DIRECTOR', 'ADMINISTRATIVO'].includes(rol))) {
      throw new ForbiddenException('No tienes autorización para consultar funciones del personal');
    }
    return this.listarAdministrativos(query, user, pagina, porPagina);
  }

  private async listarAlumnos(
    query: ListadoUsuariosDto, user: JwtUser, maestroPuro: boolean, pagina: number, porPagina: number,
  ) {
    const qb = this.alumnos.createQueryBuilder('a')
      .innerJoinAndSelect('a.usuario', 'u')
      .leftJoinAndSelect('a.plantel', 'p');
    if (maestroPuro) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM inscripciones i INNER JOIN grupos g ON g.id = i.grupo_id AND g.activo = :grupoActivo INNER JOIN ciclos_escolares ce ON ce.id = g.ciclo_id AND ce.activo = :grupoActivo INNER JOIN planteles pl ON pl.id = g.plantel_id AND pl.activo = :grupoActivo INNER JOIN grupo_materias gm ON gm.grupo_id = i.grupo_id INNER JOIN docentes d ON d.id = gm.docente_id WHERE i.alumno_id = a.id AND i.estatus = :activa AND d.usuario_id = :actorId)',
        { grupoActivo: true, activa: 'ACTIVA', actorId: user.sub },
      );
      if (query.plantelId) qb.andWhere('a.plantel_id = :plantelId', { plantelId: query.plantelId });
    } else {
      const planteles = await this.scope.resolverFiltro(user, query.plantelId);
      if (planteles !== null) qb.andWhere('a.plantel_id IN (:...planteles)', { planteles });
    }
    if (query.sinCorreo === 'true') qb.andWhere('u.email IS NULL AND u.activo=:activo AND a.estatus=:estatus', { activo: true, estatus: 'ACTIVO' });
    if (query.activacionPendiente === 'true') qb.andWhere('u.email IS NOT NULL AND u.activacion_pendiente=:pendiente AND u.activo=:activo AND a.estatus=:estatus', { pendiente: true, activo: true, estatus: 'ACTIVO' });
    this.aplicarBusqueda(qb, query.buscar, 'a.matricula');
    const [filas, total] = await qb.orderBy('a.id', 'DESC').skip((pagina - 1) * porPagina).take(porPagina).getManyAndCount();
    return { datos: filas.map((a) => ({
      id: a.id, usuarioId: a.usuarioId, matricula: a.matricula, nombre: a.usuario.nombreCompleto,
      ...(user.roles.some((r) => ['SUPERADMIN', 'ADMINISTRATIVO'].includes(r)) ? { correo: a.usuario.email, correoProveedor: a.usuario.correoProveedor, activacionPendiente: a.usuario.activacionPendiente } : {}), plantel: a.plantel?.nombre ?? null, estatus: a.estatus,
    })), total, pagina, porPagina };
  }

  private async listarDocentes(query: ListadoUsuariosDto, user: JwtUser, pagina: number, porPagina: number) {
    const planteles = await this.scope.resolverFiltro(user, query.plantelId);
    const qb = this.docentes.createQueryBuilder('d').innerJoinAndSelect('d.usuario', 'u');
    if (planteles !== null) qb.andWhere(
      'EXISTS (SELECT 1 FROM usuario_planteles up WHERE up.usuario_id = u.id AND up.activo = :activa AND up.plantel_id IN (:...planteles))',
      { activa: true, planteles },
    );
    this.aplicarBusqueda(qb, query.buscar, 'd.num_empleado');
    const [filas, total] = await qb.orderBy('d.id', 'DESC').skip((pagina - 1) * porPagina).take(porPagina).getManyAndCount();
    const nombres = await this.plantelesPorUsuario(filas.map((d) => d.usuarioId), planteles);
    return { datos: filas.map((d) => ({
      id: d.id, usuarioId: d.usuarioId, numEmpleado: d.numEmpleado, nombre: d.usuario.nombreCompleto,
      correo: d.usuario.email, correoProveedor: d.usuario.correoProveedor, planteles: nombres.get(d.usuarioId) ?? [], estatus: d.estatus,
    })), total, pagina, porPagina };
  }

  private async listarAdministrativos(query: ListadoUsuariosDto, user: JwtUser, pagina: number, porPagina: number) {
    const planteles = await this.scope.resolverFiltro(user, query.plantelId);
    const qb = this.usuarios.createQueryBuilder('u')
      .innerJoin('u.roles', 'rolFiltro', 'rolFiltro.clave IN (:...staff)', {
        staff: query.tipo === 'PERSONAL'
          ? ['MAESTRO', 'ADMINISTRATIVO', 'FINANZAS', 'DIRECTOR', 'SUPERADMIN']
          : ['ADMINISTRATIVO', 'FINANZAS', 'DIRECTOR', 'SUPERADMIN'],
      })
      .leftJoinAndSelect('u.roles', 'roles')
      .distinct(true);
    if (planteles !== null) qb.andWhere(
      'EXISTS (SELECT 1 FROM usuario_planteles up WHERE up.usuario_id = u.id AND up.activo = :activa AND up.plantel_id IN (:...planteles))',
      { activa: true, planteles },
    );
    this.aplicarBusqueda(qb, query.buscar);
    const [filas, total] = await qb.orderBy('u.id', 'DESC').skip((pagina - 1) * porPagina).take(porPagina).getManyAndCount();
    const nombres = await this.plantelesPorUsuario(filas.map((u) => u.id), planteles);
    return { datos: filas.map((u) => ({
      id: u.id, nombre: u.nombreCompleto, correo: u.email,
      roles: u.roles.map((r) => r.clave), correoProveedor: u.correoProveedor, planteles: nombres.get(u.id) ?? [], activo: u.activo,
    })), total, pagina, porPagina };
  }

  private aplicarBusqueda<T extends object>(qb: SelectQueryBuilder<T>, buscar?: string, extra?: string) {
    if (!buscar?.trim()) return;
    const campos = ['u.nombre', 'u.segundo_nombre', 'u.apellido_paterno', 'u.apellido_materno', 'u.email', ...(extra ? [extra] : [])];
    qb.andWhere(`(${campos.map((campo) => `${campo} LIKE :buscar`).join(' OR ')})`, { buscar: `%${buscar.trim()}%` });
  }

  private async plantelesPorUsuario(usuarioIds: number[], planteles?: number[] | null) {
    const mapa = new Map<number, string[]>();
    if (!usuarioIds.length) return mapa;
    const filas = await this.asignaciones.find({
      where: {
        usuarioId: In(usuarioIds), activo: true,
        ...(planteles === undefined || planteles === null ? {} : { plantelId: In(planteles) }),
      },
    });
    for (const fila of filas) mapa.set(fila.usuarioId, [...(mapa.get(fila.usuarioId) ?? []), fila.plantel.nombre]);
    return mapa;
  }

  async obtener(id: number) {
    const usuario = await this.usuarios.findOne({ where: { id } });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    return this.proyectar(usuario);
  }

  /** Asigna capacidades a personal existente sin crear un expediente docente ficticio. */
  async asignarRolesPersonal(id: number, claves: RolClave[], actor: JwtUser) {
    if (actor.portal === 'MOVIL') throw new ForbiddenException('Operación disponible solo en el portal web');
    return this.usuarios.manager.transaction(async (manager) => {
      const usuarios = manager.getRepository(Usuario);
      const actorActual = await usuarios.findOne({ where: { id: actor.sub, activo: true } });
      if (!actorActual) throw new ForbiddenException('La cuenta de quien autoriza ya no está activa');
      const destino = await usuarios.findOne({ where: { id, activo: true }, lock: { mode: 'pessimistic_write' } });
      if (!destino) throw new NotFoundException('Cuenta activa no encontrada');
      const rolesActuales = destino.roles.map((rol) => rol.clave);
      const rolesActor = actorActual.roles.map((rol) => rol.clave);
      validarCambioRolesPersonal({ sub: actorActual.id, roles: rolesActor }, id, rolesActuales, claves);

      const plantelesDestino = await manager.getRepository(UsuarioPlantel).find({
        where: { usuarioId: id, activo: true },
      });
      if (!plantelesDestino.length) throw new ForbiddenException('La cuenta requiere un plantel asignado');
      if (!rolesActor.includes('SUPERADMIN')) {
        const plantelesActor = await manager.getRepository(UsuarioPlantel).find({
          where: { usuarioId: actorActual.id, activo: true },
        });
        const permitidos = new Set(plantelesActor.map((asignacion) => asignacion.plantelId));
        if (plantelesDestino.some((asignacion) => !permitidos.has(asignacion.plantelId))) {
          throw new ForbiddenException('El personal está fuera de tus planteles autorizados');
        }
      }

      const eraMaestro = rolesActuales.includes('MAESTRO');
      const seraMaestro = claves.includes('MAESTRO');
      if (eraMaestro !== seraMaestro) {
        throw new ConflictException('El rol docente solo se modifica desde el expediente de Docentes');
      }
      if (seraMaestro) {
        const docente = await manager.getRepository(Docente).findOne({
          where: { usuarioId: id, estatus: 'ACTIVO' },
        });
        if (!docente) throw new ConflictException('Falta expediente docente activo');
      }

      destino.roles = await this.resolverRoles(claves, manager);
      if (destino.roles.length !== claves.length) throw new ConflictException('Alguno de los roles no existe');
      destino.sessionVersion = (destino.sessionVersion ?? 0) + 1;
      await usuarios.save(destino);
      await manager.getRepository(HistorialRolesUsuario).insert({
        usuarioId: id,
        actorId: actorActual.id,
        rolesAntes: [...rolesActuales].sort().join(','),
        rolesDespues: [...claves].sort().join(','),
      });
      await manager.getRepository(BitacoraActividad).insert({
        usuarioId: actorActual.id,
        metodo: 'PATCH',
        ruta: '/api/usuarios/:id/roles',
        entidad: 'Usuario',
        entidadId: id,
        resultado: 'EXITO',
        statusCode: 200,
      });
      return { id, roles: destino.roles.map((rol) => rol.clave), sesionesRevocadas: true };
    });
  }

  async detallePersonal(id: number) {
    const usuario = await this.obtener(id);
    if (usuario.roles.some(r => r.clave === 'ALUMNO') || !usuario.roles.some(r => ['ADMINISTRATIVO', 'FINANZAS', 'DIRECTOR', 'SUPERADMIN'].includes(r.clave))) throw new ConflictException('Gestiona la cuenta desde su expediente');
    const asignaciones = await this.asignaciones.find({ where: { usuarioId: id, activo: true } });
    return { ...usuario, plantelIds: asignaciones.map((a) => a.plantelId) };
  }

  async actualizarPersonal(id: number, dto: ActualizarPersonalDto, user: JwtUser) {
    const ids = [...new Set(dto.plantelIds)];
    for (const plantelId of ids) await this.scope.validarGestion(user, plantelId);
    return this.usuarios.manager.transaction(async (manager) => {
      const repo = manager.getRepository(Usuario);
      const usuario = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!usuario) throw new NotFoundException('Usuario no encontrado');
      if (usuario.roles.some(r => r.clave === 'ALUMNO') || !usuario.roles.some(r => ['ADMINISTRATIVO', 'FINANZAS', 'DIRECTOR', 'SUPERADMIN'].includes(r.clave))) throw new ConflictException('Gestiona la cuenta desde su expediente');
      const claves = dto.roles ?? usuario.roles.map((r) => r.clave);
      if (claves.includes('ALUMNO') || !claves.length || claves.includes('MAESTRO') !== usuario.roles.some(r => r.clave === 'MAESTRO')) throw new ConflictException('Conserva la función docente y selecciona roles de personal autorizado');
      if (!claves.includes('SUPERADMIN') && !ids.length) throw new ConflictException('Asigna al menos un plantel al personal');
      for (const plantelId of ids) if (!await manager.getRepository(Plantel).findOneBy({ id: plantelId, activo: true })) throw new ConflictException('Plantel inactivo o inexistente');
      const asignaciones = manager.getRepository(UsuarioPlantel);
      if (usuario.roles.some(r => r.clave === 'MAESTRO')) {
        const docente = await manager.getRepository(Docente).findOneBy({ usuarioId: id });
        if (!docente || docente.estatus !== 'ACTIVO') throw new ConflictException('Revisa el expediente docente antes de modificar el alcance');
        const anteriores = await asignaciones.find({ where: { usuarioId: id, activo: true } });
        for (const a of anteriores) {
          if (ids.includes(a.plantelId)) continue;
          const clases = await manager.getRepository(GrupoMateria).count({ where: { docenteId: docente.id, grupo: { plantelId: a.plantelId, activo: true, ciclo: { activo: true } } } });
          if (clases) throw new ConflictException('Reasigna las clases antes de quitar el plantel del personal docente');
        }
      }
      await asignaciones.update({ usuarioId: id }, { activo: false });
      for (const plantelId of ids) {
        const previa = await asignaciones.findOneBy({ usuarioId: id, plantelId });
        if (previa) await asignaciones.update({ usuarioId: id, plantelId }, { activo: true });
        else await asignaciones.insert({ usuarioId: id, plantelId, activo: true });
      }
      usuario.sessionVersion++;
      await repo.save(usuario);
      const { plantelIds: _planteles, ...datos } = dto;
      void _planteles;
      return this.actualizar(id, datos, manager);
    });
  }

  /** Crea identidad laboral separada; conserva matrícula, expediente y acceso móvil del alumno. */
  async vincularAlumnoPersonal(dto: VincularAlumnoPersonalDto, actor: JwtUser) {
    if (actor.portal === 'MOVIL') throw new ForbiddenException('Solo disponible desde el portal web');
    return this.usuarios.manager.transaction(async (manager) => {
      const usuarios = manager.getRepository(Usuario);
      const actorActual = await usuarios.findOne({ where: { id: actor.sub, activo: true } });
      if (!actorActual) throw new ForbiddenException('El responsable no cuenta con una sesión válida');
      const rolesActor = actorActual.roles.map((rol) => rol.clave);
      validarCambioRolesPersonal({ sub: actorActual.id, roles: rolesActor }, null, [], dto.roles);
      const alumno = await manager.getRepository(Alumno).findOne({
        where: { id: dto.alumnoId }, lock: { mode: 'pessimistic_write' },
        loadEagerRelations: false,
      });
      if (!alumno) throw new NotFoundException('Expediente del alumno no encontrado');
      await this.scope.validarGestion({ ...actor, roles: rolesActor }, alumno.plantelId, manager);
      const usuarioAlumno = await usuarios.findOne({ where: { id: alumno.usuarioId, activo: true } });
      if (!usuarioAlumno || !usuarioAlumno.roles.some((rol) => rol.clave === 'ALUMNO')) {
        throw new ConflictException('El expediente no tiene una cuenta de alumno activa');
      }
      const vinculos = manager.getRepository(UsuarioVinculoPersona);
      if (await vinculos.findOneBy({ alumnoUsuarioId: usuarioAlumno.id })) {
        throw new ConflictException('El alumno ya tiene una identidad laboral vinculada');
      }
      const personal = await this.crear({
        email: dto.emailInstitucional,
        password: randomBytes(32).toString('base64url'),
        nombre: usuarioAlumno.nombre,
        segundoNombre: usuarioAlumno.segundoNombre,
        apellidoPaterno: usuarioAlumno.apellidoPaterno,
        apellidoMaterno: usuarioAlumno.apellidoMaterno,
        telefono: usuarioAlumno.telefono,
        roles: dto.roles,
      }, manager);
      await usuarios.update({ id: personal.id }, { activacionPendiente: true });
      await manager.getRepository(UsuarioPlantel).insert({
        usuarioId: personal.id, plantelId: alumno.plantelId, activo: true,
      });
      await vinculos.insert({
        alumnoUsuarioId: usuarioAlumno.id,
        personalUsuarioId: personal.id,
        autorizadoPorId: actorActual.id,
        motivo: dto.motivo.trim(),
      });
      await manager.getRepository(BitacoraActividad).insert({
        usuarioId: actorActual.id,
        metodo: 'POST',
        ruta: '/api/usuarios/promociones-alumno',
        entidad: 'Usuario',
        entidadId: personal.id,
        resultado: 'EXITO',
        statusCode: 201,
      });
      return {
        personalUsuarioId: personal.id,
        email: personal.email,
        roles: dto.roles,
        activacionPendiente: true,
      };
    });
  }

  async crearPersonal(dto: CrearPersonalDto, user: JwtUser) {
    if (dto.roles.some((rol) => rol === 'ALUMNO' || rol === 'MAESTRO')) throw new ConflictException('Crea la cuenta desde Alumnos o Docentes');
    if (!dto.roles.includes('SUPERADMIN') && !dto.plantelIds?.length) throw new ConflictException('Asigna al menos un plantel al personal');
    const ids = [...new Set(dto.plantelIds ?? [])];
    for (const id of ids) await this.scope.validarGestion(user, id);
    return this.usuarios.manager.transaction(async (manager) => {
      for (const id of ids) {
        if (!await manager.getRepository(Plantel).findOne({ where: { id, activo: true } })) throw new ConflictException('Selecciona planteles activos');
      }
      const usuario = await this.crear({ ...dto, password: randomBytes(32).toString('base64url') }, manager);
      await manager.getRepository(Usuario).update({ id: usuario.id }, { activacionPendiente: true });
      const asignaciones = manager.getRepository(UsuarioPlantel);
      await asignaciones.save(ids.map((plantelId) => asignaciones.create({ usuarioId: usuario.id, plantelId, activo: true })));
      return usuario;
    });
  }

  /** Reutilizable por Alumnos/Docentes para crear la cuenta asociada. */
  async crear(dto: CrearUsuarioDto, manager?: EntityManager): Promise<UsuarioPublico> {
    if (!manager && dto.roles.some((rol) => rol === 'ALUMNO' || rol === 'MAESTRO')) {
      throw new ConflictException('Crea ALUMNO desde Alumnos y MAESTRO desde Docentes para generar su expediente');
    }
    const usuarios = manager?.getRepository(Usuario) ?? this.usuarios;
    const existe = await usuarios.findOne({ where: { email: dto.email }, withDeleted: true });
    if (existe) throw new ConflictException('El correo ya está registrado');

    const roles = await this.resolverRoles(dto.roles, manager);
    const usuario = usuarios.create({
      email: dto.email,
      passwordHash: await hashPasswordNueva(dto.password),
      nombre: dto.nombre,
      segundoNombre: dto.segundoNombre ?? null,
      apellidoPaterno: dto.apellidoPaterno,
      apellidoMaterno: dto.apellidoMaterno ?? null,
      telefono: dto.telefono ?? null,
      roles, passwordChangeRequired: true,
      correoProveedor: dto.correoProveedor ?? proveedorCorreoPredeterminado(dto.roles),
    });
    return this.proyectar(await usuarios.save(usuario));
  }

  async actualizar(id: number, dto: ActualizarUsuarioDto, manager?: EntityManager) {
    if (!manager) return this.usuarios.manager.transaction((m) => this.actualizarBloqueado(id, dto, m, false));
    return this.actualizarBloqueado(id, dto, manager, true);
  }

  private async actualizarBloqueado(id: number, dto: ActualizarUsuarioDto, manager: EntityManager, desdeExpediente: boolean) {
    const usuarios = manager.getRepository(Usuario);
    const usuario = await usuarios.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    if (!desdeExpediente && dto.activo !== undefined && usuario.roles.some((r) => ['ALUMNO', 'MAESTRO'].includes(r.clave))) {
      throw new ConflictException('Gestiona el estado de la cuenta desde su expediente');
    }
    if (dto.password) { usuario.passwordHash = await hashPasswordNueva(dto.password); usuario.passwordChangeRequired = true; }
    const cambiaEstado = dto.activo !== undefined && dto.activo !== usuario.activo;
    if (dto.password || cambiaEstado) usuario.sessionVersion = (usuario.sessionVersion ?? 0) + 1;
    if (dto.roles) {
      if (!desdeExpediente) throw new ConflictException('Gestiona los roles y planteles desde la edición de personal');
      for (const rol of ['ALUMNO', 'MAESTRO'] as const) {
        if (dto.roles.includes(rol) !== usuario.roles.some((r) => r.clave === rol)) {
          throw new ConflictException('Los roles de alumno y docente se gestionan desde sus expedientes');
        }
      }
      usuario.roles = await this.resolverRoles(dto.roles, manager);
      usuario.sessionVersion = (usuario.sessionVersion ?? 0) + 1;
    }
    Object.assign(usuario, {
      nombre: dto.nombre ?? usuario.nombre,
      segundoNombre: dto.segundoNombre === undefined ? usuario.segundoNombre : dto.segundoNombre,
      apellidoPaterno: dto.apellidoPaterno ?? usuario.apellidoPaterno,
      apellidoMaterno: dto.apellidoMaterno === undefined ? usuario.apellidoMaterno : dto.apellidoMaterno,
      telefono: dto.telefono === undefined ? usuario.telefono : dto.telefono,
      activo: dto.activo ?? usuario.activo,
      correoProveedor: dto.correoProveedor ?? usuario.correoProveedor,
    });
    const guardado = await usuarios.save(usuario);
    if (dto.password || cambiaEstado || dto.roles !== undefined) {
      // Los códigos ya emitidos no llevan sessionVersion. Revocarlos en la misma
      // transacción evita que una baja/reactivación o un cambio de credenciales
      // devuelva validez a un enlace anterior. El outbox valida su propia versión.
      await manager.getRepository(ActivacionToken).update({ usuarioId: id, usado: false }, { usado: true });
      await manager.getRepository(PasswordResetToken).update({ usuarioId: id, usado: false }, { usado: true });
    }
    return this.proyectar(guardado);
  }

  async desactivar(id: number) {
    await this.actualizar(id, { activo: false });
    return { ok: true };
  }

  private async resolverRoles(claves: RolClave[], manager?: EntityManager): Promise<Rol[]> {
    // Regla del dominio: ALUMNO es excluyente con cualquier rol de staff
    if (claves.includes('ALUMNO') && claves.length > 1) {
      throw new ConflictException('El rol ALUMNO no puede combinarse con roles de personal');
    }
    return (manager?.getRepository(Rol) ?? this.roles).find({ where: { clave: In(claves) } });
  }

  private proyectar(usuario: Usuario): UsuarioPublico {
    return {
      id: usuario.id,
      email: usuario.email,
      correoProveedor: usuario.correoProveedor ?? proveedorCorreoPredeterminado(usuario.roles?.map((r) => r.clave) ?? []),
      nombre: usuario.nombre,
      segundoNombre: usuario.segundoNombre ?? null,
      apellidoPaterno: usuario.apellidoPaterno,
      apellidoMaterno: usuario.apellidoMaterno,
      telefono: usuario.telefono,
      activo: usuario.activo,
      roles: usuario.roles,
      nombreCompleto: usuario.nombreCompleto,
    };
  }
}
