import { clasePublica } from '../common/clase-publica';
import { condicionBusquedaAlumno } from '../common/busqueda-alumno';
import { PaginacionDto } from '../common/paginacion.dto';
import { clasesRecursadas } from '../recursamientos/acceso-recursamiento';
import { ParticipacionAsignatura } from '../entities/participacion-asignatura.entity';
import { EgresoAlumno } from '../entities/egreso-alumno.entity';
import { cicloParaEgreso, fechaElegibleArchivo } from './egreso-alumno';
import { esConflictoUnico } from '../academico/conflictos';
import { randomBytes } from 'crypto';
import { Usuario } from '../entities/usuario.entity';
import { esMaestroRestringido } from '../common/politica-acceso';
import { BitacoraAcademica } from '../entities/bitacora-academica.entity';
import { inscripcionVigente } from '../common/contexto-academico';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Alumno } from '../entities/alumno.entity';
import { Plantel } from '../entities/plantel.entity';
import { Inscripcion } from '../entities/inscripcion.entity';
import { GrupoMateria } from '../entities/grupo-materia.entity';
import { UsuariosService } from '../usuarios/usuarios.service';
import { JwtUser } from '../common/current-user.decorator';
import { ScopeService } from '../planteles/scope.service';
import { ActualizarAlumnoDto, CrearAlumnoDto, ListarAlumnosDto, EditarMiPerfilAlumnoDto } from './alumnos.dto';

@Injectable()
export class AlumnosService {
  constructor(
    @InjectRepository(Alumno) private readonly alumnos: Repository<Alumno>,
    @InjectRepository(Inscripcion) private readonly inscripciones: Repository<Inscripcion>,
    @InjectRepository(GrupoMateria) private readonly grupoMaterias: Repository<GrupoMateria>,
    private readonly usuarios: UsuariosService,
    private readonly scope: ScopeService,
    private readonly dataSource: DataSource,
  ) {}

  async listar(query: ListarAlumnosDto, user?: JwtUser) {
    const pagina = query.pagina || 1;
    const porPagina = query.porPagina || 10;
    const maestroPuro = user ? esMaestroRestringido(user) : false;
    const planteles = user && !maestroPuro ? await this.scope.resolverFiltro(user, query.plantelId) : null;
    const qb = this.alumnos
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.usuario', 'u')
      .leftJoinAndSelect('a.plantel', 'p');
    if (planteles !== null) qb.andWhere('a.plantel_id IN (:...planteles)', { planteles });
    qb.andWhere("NOT EXISTS (SELECT 1 FROM egresos_alumnos eg WHERE eg.alumno_id = a.id AND (eg.estado_archivo = 'ARCHIVADO' OR (eg.estado_archivo = 'VIGENTE' AND eg.archivar_desde <= :hoyArchivo)))", {hoyArchivo:new Date()});
    if (query.estatus) qb.andWhere('a.estatus = :estatusAlumno', { estatusAlumno: query.estatus });
    if (query.vista === 'EGRESADOS') qb.andWhere('a.estatus = :egresado', { egresado: 'EGRESADO' });
    if (query.vista === 'REGULARES') qb.andWhere('a.estatus <> :egresado', { egresado: 'EGRESADO' });

    const contexto = [
      ['g.nivel_id', query.nivelId], ['g.carrera_id', query.carreraId],
      ['g.periodo_academico_id', query.periodoAcademicoId], ['g.id', query.grupoId],
    ] as const;
    if (maestroPuro || contexto.some(([, valor]) => valor !== undefined)) {
      const condiciones = ['i.alumno_id = a.id'];
      let relaciones = '';
      if (maestroPuro && user) {
        relaciones = ' INNER JOIN ciclos_escolares ce ON ce.id = g.ciclo_id INNER JOIN planteles pl ON pl.id = g.plantel_id INNER JOIN grupo_materias gm ON gm.grupo_id = g.id INNER JOIN docentes d ON d.id = gm.docente_id';
        condiciones.push('g.activo = :grupoActivo', 'ce.activo = :grupoActivo', 'pl.activo = :grupoActivo', 'i.estatus = :estatusInscripcion', 'd.usuario_id = :docenteUsuarioId');
        if (query.plantelId) condiciones.push('g.plantel_id = :plantelSolicitado');
      } else if (planteles !== null) condiciones.push('g.plantel_id IN (:...planteles)');
      const parametros: Record<string, number> = {};
      for (const [indice, [campo, valor]] of contexto.entries()) {
        if (valor === undefined) continue;
        const clave = 'contexto' + indice;
        condiciones.push(campo + ' = :' + clave);
        parametros[clave] = valor;
      }
      qb.andWhere('EXISTS (SELECT 1 FROM inscripciones i INNER JOIN grupos g ON g.id = i.grupo_id' + relaciones + ' WHERE ' + condiciones.join(' AND ') + ')',
        { ...parametros, grupoActivo: true, estatusInscripcion: 'ACTIVA', docenteUsuarioId: user?.sub, plantelSolicitado: query.plantelId });
    }
    if (query.buscar?.trim()) {
      qb.andWhere(condicionBusquedaAlumno('a', 'u'), {
        buscar: `%${query.buscar.trim()}%`,
      });
    }
    const [datos, total] = await qb
      .orderBy('a.id', 'DESC')
      .skip((pagina - 1) * porPagina)
      .take(porPagina)
      .getManyAndCount();
    const administrativo = user?.roles.some((rol) => ['ADMINISTRATIVO', 'SUPERADMIN'].includes(rol)) ?? false;
    return {
      datos: datos.map((a) => ({
        id: a.id,
        matricula: a.matricula,
        estatus: a.estatus,
        usuario: {
          nombre: a.usuario.nombre,
          segundoNombre: a.usuario.segundoNombre ?? null,
          apellidoPaterno: a.usuario.apellidoPaterno,
          apellidoMaterno: a.usuario.apellidoMaterno,
          ...(administrativo ? { email: a.usuario.email } : {}),
        },
        plantel: a.plantel ? { id: a.plantel.id, nombre: a.plantel.nombre } : null,
      })),
      total,
      pagina,
      porPagina,
    };
  }

  async obtener(id: number, user?: JwtUser) {
    const alumno = await this.alumnos.findOne({ where: { id } });
    if (!alumno) throw new NotFoundException('Alumno no encontrado');
    if (user) {
      const maestroPuro = esMaestroRestringido(user);
      if (maestroPuro) {
        const permitido = await this.inscripciones
          .createQueryBuilder('i')
          .where('i.alumno_id = :alumnoId', { alumnoId: id })
          .andWhere('i.estatus = :estatus', { estatus: 'ACTIVA' })
          .andWhere(
            'EXISTS (SELECT 1 FROM grupos g INNER JOIN ciclos_escolares ce ON ce.id = g.ciclo_id AND ce.activo = :grupoActivo INNER JOIN planteles pl ON pl.id = g.plantel_id AND pl.activo = :grupoActivo INNER JOIN grupo_materias gm ON gm.grupo_id = g.id INNER JOIN docentes d ON d.id = gm.docente_id WHERE g.id = i.grupo_id AND g.activo = :grupoActivo AND d.usuario_id = :usuarioId)',
            { grupoActivo: true, usuarioId: user.sub },
          )
          .getCount();
        if (!permitido) throw new ForbiddenException('El alumno no pertenece a uno de tus grupos');
      }
      if (!maestroPuro) await this.scope.validarGestion(user, alumno.plantelId);
    }
    if(user&&alumno.estatus==='EGRESADO'){
      const e=await this.dataSource.getRepository(EgresoAlumno).findOneBy({alumnoId:id});
      if(e&&(e.estadoArchivo==='ARCHIVADO'||(e.estadoArchivo==='VIGENTE'&&e.archivarDesde<=new Date())))throw new NotFoundException('Consulta el expediente histórico por matrícula');
    }
    return alumno;
  }

  async obtenerParaApi(id: number, user: JwtUser) {
    const alumno = await this.obtener(id, user);
    const publico = {
      id: alumno.id,
      matricula: alumno.matricula,
      estatus: alumno.estatus,
      plantelId: alumno.plantelId,
      plantel: alumno.plantel ? { id: alumno.plantel.id, nombre: alumno.plantel.nombre } : null,
      usuario: {
        id: alumno.usuario.id,
        nombre: alumno.usuario.nombre,
        segundoNombre: alumno.usuario.segundoNombre ?? null,
        apellidoPaterno: alumno.usuario.apellidoPaterno,
        apellidoMaterno: alumno.usuario.apellidoMaterno,
      },
    };
    if (!user.roles.some((rol) => ['ADMINISTRATIVO', 'SUPERADMIN'].includes(rol))) return publico;
    return {
      ...publico,
      curp: alumno.curp,
      fechaNacimiento: alumno.fechaNacimiento,
      tutorNombre: alumno.tutorNombre,
      tutorTelefono: alumno.tutorTelefono,
      direccion: alumno.direccion,
      usuario: {
        ...publico.usuario,
        email: alumno.usuario.email,
        correoPersonal: alumno.usuario.correoPersonal,
        telefono: alumno.usuario.telefono,
        correoProveedor: alumno.usuario.correoProveedor,
      },
    };
  }

  async obtenerPorUsuario(usuarioId: number, manager?: EntityManager) {
    const alumnos = manager?.getRepository(Alumno) ?? this.alumnos;
    const alumno = await alumnos.findOne({ where: { usuarioId } });
    if (!alumno) throw new NotFoundException('El usuario no tiene expediente de alumno');
    return alumno;
  }

  async historial(id: number, user: JwtUser) {
    const alumno = await this.obtener(id, user);
    const inscripciones = await this.inscripciones.find({ where: { alumnoId: alumno.id }, order: { id: 'DESC' } });
    const permitidos = await this.scope.plantelesDe(user);
    return inscripciones
      .filter((i) => permitidos === null || permitidos.includes(i.grupo.plantelId))
      .map((i) => this.proyectarHistorial(i));
  }

  async historialPaginado(id: number, user: JwtUser, query: PaginacionDto) {
    await this.obtener(id, user);
    const permitidos = await this.scope.plantelesDe(user);
    if (permitidos !== null && permitidos.length === 0) {
      return { datos: [], total: 0, pagina: query.pagina, porPagina: query.porPagina };
    }
    const qb = this.inscripciones
      .createQueryBuilder('i')
      .innerJoinAndSelect('i.grupo', 'g')
      .innerJoinAndSelect('g.ciclo', 'c')
      .innerJoinAndSelect('g.plantel', 'p')
      .where('i.alumnoId = :alumnoId', { alumnoId: id });
    if (permitidos !== null) qb.andWhere('g.plantelId IN (:...planteles)', { planteles: permitidos });
    const [inscripciones, total] = await qb
      .orderBy('i.id', 'DESC')
      .skip((query.pagina - 1) * query.porPagina)
      .take(query.porPagina)
      .getManyAndCount();
    const egreso = await this.dataSource.getRepository(EgresoAlumno).findOneBy({ alumnoId: id });
    return {
      datos: inscripciones.map((i) => this.proyectarHistorial(i)),
      total,
      pagina: query.pagina,
      porPagina: query.porPagina,
      egreso: egreso
        ? {
            cicloId: egreso.cicloId,
            fechaEgreso: egreso.fechaEgreso,
            fechaDocumental: egreso.fechaDocumental ?? null,
            archivarDesde: egreso.archivarDesde,
            estadoArchivo: egreso.estadoArchivo,
          }
        : null,
    };
  }

  private proyectarHistorial(i: Inscripcion) {
    return {
      id: i.id,
      grupoId: i.grupoId,
      estatus: i.estatus,
      fechaInscripcion: i.fechaInscripcion,
      grupo: {
        id: i.grupo.id,
        nombre: i.grupo.nombre,
        ciclo: i.grupo.ciclo,
        plantel: { id: i.grupo.plantelId, nombre: i.grupo.plantel.nombre },
      },
    };
  }

  async perfilPropio(usuarioId: number) {
    const alumno = await this.obtenerPorUsuario(usuarioId);
    return {
      id: alumno.id,
      matricula: alumno.matricula,
      estatus: alumno.estatus,
      curp: alumno.curp,
      tutorNombre: alumno.tutorNombre,
      tutorTelefono: alumno.tutorTelefono,
      fechaNacimiento: alumno.fechaNacimiento,
      direccion: alumno.direccion,
      usuario: {
        telefono: alumno.usuario.telefono,
        correoPersonal: alumno.usuario.correoPersonal,
        nombre: alumno.usuario.nombre,
        segundoNombre: alumno.usuario.segundoNombre ?? null,
        apellidoPaterno: alumno.usuario.apellidoPaterno,
        apellidoMaterno: alumno.usuario.apellidoMaterno,
        nombreCompleto: alumno.usuario.nombreCompleto,
        email: alumno.usuario.email,
      },
    };
  }

  async editarMiPerfil(usuarioId: number, dto: EditarMiPerfilAlumnoDto) {
    await this.dataSource.transaction(async (manager) => {
      const alumno = await manager.getRepository(Alumno).findOne({
        where: { usuarioId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!alumno) throw new NotFoundException('El usuario no tiene expediente de alumno');
      if (alumno.estatus !== 'ACTIVO') throw new ForbiddenException('Tu expediente no permite cambios');
      const cuenta: Partial<Pick<Usuario, 'correoPersonal' | 'telefono'>> = {};
      if (dto.correoPersonal !== undefined) cuenta.correoPersonal = dto.correoPersonal;
      if (dto.telefono !== undefined) cuenta.telefono = dto.telefono;
      if (Object.keys(cuenta).length) await manager.getRepository(Usuario).update({ id: usuarioId }, cuenta);
      if (dto.fechaNacimiento !== undefined) alumno.fechaNacimiento = dto.fechaNacimiento;
      if (dto.tutorNombre !== undefined) alumno.tutorNombre = dto.tutorNombre;
      if (dto.tutorTelefono !== undefined) alumno.tutorTelefono = dto.tutorTelefono;
      if (dto.direccion !== undefined) alumno.direccion = dto.direccion;
      await manager.getRepository(Alumno).save(alumno);
      await manager.getRepository(BitacoraAcademica).insert({
        usuarioId,
        plantelId: alumno.plantelId,
        accion: 'ALUMNO_ACTUALIZA_CONTACTO',
        entidadId: alumno.id,
        detalle: 'Autogestión de información personal; sin datos sensibles en bitácora',
        fecha: new Date(),
      });
    });
    return this.perfilPropio(usuarioId);
  }

  async crear(dto: CrearAlumnoDto, user?: JwtUser) {
    if (user) await this.scope.validarGestion(user, dto.plantelId);
    const existe = await this.alumnos.findOne({ where: { matricula: dto.matricula }, withDeleted: true });
    if (existe) throw new ConflictException('La matrícula ya está registrada');

    return this.identidadTx(async (manager) => {
      await this.validarCurp(manager, dto.curp);
      const plantel = await manager.getRepository(Plantel).findOne({ where: { id: dto.plantelId, activo: true } });
      if (!plantel) throw new ConflictException('El plantel no está activo');
      const usuario = await this.usuarios.crear(
        {
          email: dto.email,
          password: randomBytes(32).toString('base64url'),
          nombre: dto.nombre,
          segundoNombre: dto.segundoNombre,
          apellidoPaterno: dto.apellidoPaterno,
          apellidoMaterno: dto.apellidoMaterno,
          telefono: dto.telefono,
          roles: ['ALUMNO'],
          correoProveedor: dto.correoProveedor,
        },
        manager,
      );
      await manager.getRepository(Usuario).update({ id: usuario.id }, { correoPersonal: dto.correoPersonal ?? null });
      await manager.getRepository(Usuario).update({ id: usuario.id }, { activacionPendiente: true });
      const alumnos = manager.getRepository(Alumno);
      return alumnos.save(
        alumnos.create({
          usuarioId: usuario.id,
          plantelId: dto.plantelId,
          matricula: dto.matricula,
          curp: dto.curp,
          fechaNacimiento: dto.fechaNacimiento ?? null,
          tutorNombre: dto.tutorNombre ?? null,
          tutorTelefono: dto.tutorTelefono ?? null,
          direccion: dto.direccion ?? null,
        }),
      );
    });
  }

  private async identidadTx<T>(f: (m: EntityManager) => Promise<T>): Promise<T> {
    try { return await this.dataSource.transaction(f); }
    catch (e) {
      if (esConflictoUnico(e)) throw new ConflictException('La CURP, matrícula o correo ya están registrados; consulta el expediente existente');
      throw e;
    }
  }

  private async validarCurp(manager: EntityManager, curp: string | null | undefined, id?: number) {
    if (!curp || !/^[A-ZÑ&]{4}\d{6}[HM][A-ZÑ]{5}[A-Z0-9]\d$/.test(curp.trim().toUpperCase()))
      throw new BadRequestException('La CURP es obligatoria y debe tener formato válido');
    const existente = await manager.getRepository(Alumno).findOne({ where: { curp: curp.trim().toUpperCase() }, withDeleted: true });
    if (existente && existente.id !== id) throw new ConflictException('La CURP ya pertenece a un expediente; utiliza el alumno existente');
  }

  async actualizar(id: number, dto: ActualizarAlumnoDto, user?: JwtUser) {
    if (dto.estatus !== undefined)
      throw new BadRequestException('Usa las acciones de baja o egreso para cambiar el estado');
    if (dto.plantelId !== undefined) throw new BadRequestException('Usa la transferencia para cambiar de plantel');
    return this.identidadTx(async (manager) => {
      const alumnos = manager.getRepository(Alumno);
      const alumno = await alumnos.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!alumno) throw new NotFoundException('Alumno no encontrado');
      if (user) {
        await this.scope.validarGestion(user, alumno.plantelId, manager);
      }
      if (dto.curp !== undefined) {
        await this.validarCurp(manager, dto.curp, id);
        dto.curp = dto.curp!.trim().toUpperCase();
      }
      if (
        [
          dto.nombre,
          dto.segundoNombre,
          dto.apellidoPaterno,
          dto.apellidoMaterno,
          dto.telefono,
          dto.correoProveedor,
          dto.correoPersonal,
        ].some((v) => v !== undefined)
      ) {
        await this.usuarios.actualizar(
          alumno.usuarioId,
          {
            nombre: dto.nombre,
            segundoNombre: dto.segundoNombre,
            apellidoPaterno: dto.apellidoPaterno,
            apellidoMaterno: dto.apellidoMaterno,
            telefono: dto.telefono,
            correoProveedor: dto.correoProveedor,
          },
          manager,
        );
        if (dto.correoPersonal !== undefined) {
          await manager.getRepository(Usuario).update({ id: alumno.usuarioId }, { correoPersonal: dto.correoPersonal });
        }
      }
      Object.assign(alumno, {
        curp: dto.curp === undefined ? alumno.curp : dto.curp,
        fechaNacimiento: dto.fechaNacimiento === undefined ? alumno.fechaNacimiento : dto.fechaNacimiento,
        tutorNombre: dto.tutorNombre === undefined ? alumno.tutorNombre : dto.tutorNombre,
        tutorTelefono: dto.tutorTelefono === undefined ? alumno.tutorTelefono : dto.tutorTelefono,
        direccion: dto.direccion === undefined ? alumno.direccion : dto.direccion,
      });
      await alumnos.save(alumno);
      return alumnos.findOneOrFail({ where: { id } });
    });
  }

  async baja(id: number, user?: JwtUser) {
    return this.dataSource.transaction(async (manager) => {
      const alumnos = manager.getRepository(Alumno);
      const alumno = await alumnos.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!alumno) throw new NotFoundException('Alumno no encontrado');
      if (user) await this.scope.validarGestion(user, alumno.plantelId, manager);
      if (alumno.estatus !== 'ACTIVO')
        throw new ConflictException(
          'Solo puede darse de baja un alumno activo; un egresado conserva su estado histórico',
        );
      alumno.estatus = 'BAJA';
      await alumnos.save(alumno);

      await manager.getRepository(Inscripcion).update({ alumnoId: id, estatus: 'ACTIVA' }, { estatus: 'BAJA' });
      await manager
        .getRepository(ParticipacionAsignatura)
        .update({ alumnoId: id, estado: 'ACTIVA' }, { estado: 'BAJA', activoClave: null });
      await this.usuarios.actualizar(alumno.usuarioId, { activo: false }, manager);
      if (user)
        await manager
          .getRepository(BitacoraAcademica)
          .insert({
            usuarioId: user.sub,
            plantelId: alumno.plantelId,
            accion: 'ALUMNO_BAJA',
            entidadId: id,
            detalle: 'Transición explícita: cuenta e inscripciones desactivadas',
            fecha: new Date(),
          });
      return { ok: true };
    });
  }

  /** Egresar conserva el expediente; el piloto no habilita acceso de egresados. */
  async egresar(id: number, user: JwtUser) {
    return this.dataSource.transaction(async (manager) => {
      const alumnos = manager.getRepository(Alumno);
      const alumno = await alumnos.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!alumno) throw new NotFoundException('Alumno no encontrado');
      await this.scope.validarGestion(user, alumno.plantelId, manager);
      if (alumno.estatus !== 'ACTIVO') throw new ConflictException('Solo puede egresar un alumno activo');
      if (!alumno.curp || !/^[A-ZÑ&]{4}\d{6}[HM][A-ZÑ]{5}[A-Z0-9]\d$/.test(alumno.curp)) {
        throw new ConflictException('Corrige la CURP antes del egreso para evitar expedientes duplicados');
      }
      const inscripciones = await manager.getRepository(Inscripcion).find({ where: { alumnoId: id } });
      const ciclo = cicloParaEgreso(inscripciones);
      if (await manager.getRepository(EgresoAlumno).existsBy({ alumnoId: id })) {
        throw new ConflictException('El alumno ya tiene un egreso registrado');
      }
      const fechaEgreso = new Date();
      try {
        await manager.getRepository(EgresoAlumno).insert({
          alumnoId: id,
          cicloId: ciclo.id,
          curp: alumno.curp,
          fechaEgreso,
          archivarDesde: fechaElegibleArchivo(fechaEgreso),
          estadoArchivo: 'VIGENTE',
          rutaArchivo: null,
          sha256Archivo: null,
          archivadoEn: null,
        });
      } catch (error) {
        const motor = (error as { driverError?: unknown }).driverError ?? error;
        if (esConflictoUnico(motor)) {
          throw new ConflictException(
            'La CURP o el alumno ya tiene un egreso registrado; revisa el expediente antes de continuar',
          );
        }
        throw error;
      }
      alumno.estatus = 'EGRESADO';
      await alumnos.save(alumno);
      await manager.getRepository(Inscripcion).update({ alumnoId: id, estatus: 'ACTIVA' }, { estatus: 'HISTORICA' });
      await manager
        .getRepository(ParticipacionAsignatura)
        .update({ alumnoId: id, estado: 'ACTIVA' }, { estado: 'BAJA', activoClave: null });
      await this.usuarios.actualizar(alumno.usuarioId, { activo: false }, manager);
      if (user)
        await manager
          .getRepository(BitacoraAcademica)
          .insert({
            usuarioId: user.sub,
            plantelId: alumno.plantelId,
            accion: 'ALUMNO_EGRESADO',
            entidadId: id,
            detalle: 'Transición explícita: cuenta e inscripciones desactivadas',
            fecha: new Date(),
          });
      return { ok: true };
    });
  }

  /** La transferencia termina las inscripciones anteriores y conserva su historial. */
  async transferir(id: number, plantelId: number, user: JwtUser) {
    return this.dataSource.transaction(async (manager) => {
      const alumnos = manager.getRepository(Alumno);
      const alumno = await alumnos.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!alumno) throw new NotFoundException('Alumno no encontrado');
      await this.scope.validarGestion(user, alumno.plantelId, manager);
      await this.scope.validarGestion(user, plantelId, manager);
      if (alumno.estatus !== 'ACTIVO') throw new ConflictException('Solo puede transferirse un alumno activo');
      if (alumno.plantelId === plantelId) throw new ConflictException('El alumno ya pertenece a ese plantel');
      const destino = await manager.getRepository(Plantel).findOne({ where: { id: plantelId, activo: true } });
      if (!destino) throw new NotFoundException('Plantel de destino activo no encontrado');
      await manager.getRepository(Inscripcion).update({ alumnoId: id, estatus: 'ACTIVA' }, { estatus: 'BAJA' });
      await manager
        .getRepository(ParticipacionAsignatura)
        .update({ alumnoId: id, estado: 'ACTIVA' }, { estado: 'BAJA', activoClave: null });
      await manager
        .getRepository(BitacoraAcademica)
        .insert({
          usuarioId: user.sub,
          plantelId: alumno.plantelId,
          accion: 'ALUMNO_TRANSFERIDO',
          entidadId: id,
          detalle: `origen=${alumno.plantelId}; destino=${plantelId}; inscripciones anteriores desactivadas`,
          fecha: new Date(),
        });
      alumno.plantelId = plantelId;
      alumno.plantel = destino;
      await alumnos.save(alumno);
      return { ok: true, mensaje: 'Transferencia completada; inscribe al alumno en el grupo de destino' };
    });
  }

  async reactivar(id: number, motivo: string, user: JwtUser) {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Alumno);
      const alumno = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!alumno) throw new NotFoundException('Alumno no encontrado');
      await this.scope.validarGestion(user, alumno.plantelId, manager);
      if (alumno.estatus !== 'BAJA')
        throw new ConflictException('Solo se reactiva una baja; un egresado requiere otro proceso institucional');
      if (!(await manager.getRepository(Plantel).findOneBy({ id: alumno.plantelId, activo: true })))
        throw new ConflictException('El plantel no está activo');
      await repo.update(id, { estatus: 'ACTIVO' });
      await this.usuarios.actualizar(alumno.usuarioId, { activo: true }, manager);
      await manager
        .getRepository(BitacoraAcademica)
        .insert({
          usuarioId: user.sub,
          plantelId: alumno.plantelId,
          accion: 'ALUMNO_REACTIVADO',
          entidadId: id,
          detalle: motivo,
          fecha: new Date(),
        });
      return {
        ok: true,
        mensaje: 'Expediente reactivado; inscribe explícitamente al alumno. No se restauran inscripciones.',
      };
    });
  }

  async consultarMisMaterias(usuarioId: number, q: PaginacionDto) {
    const alumno = await this.obtenerPorUsuario(usuarioId);
    const inscripciones = await this.inscripciones.find({ where: { ...inscripcionVigente, alumnoId: alumno.id } });
    const recursadas = await clasesRecursadas(this.dataSource.manager, alumno.id);
    const grupoIds = [...new Set(inscripciones.map((i) => i.grupoId))];
    if (!grupoIds.length && !recursadas.length)
      return { datos: [], total: 0, pagina: q.pagina, porPagina: q.porPagina };
    const [datos, total] = await this.grupoMaterias.findAndCount({
      where: [
        ...(grupoIds.length ? [{ grupoId: In(grupoIds) }] : []),
        ...(recursadas.length ? [{ id: In(recursadas) }] : []),
      ],
      order: { grupoId: 'ASC', materiaId: 'ASC', id: 'ASC' },
      skip: (q.pagina - 1) * q.porPagina,
      take: q.porPagina,
    });
    return { datos: datos.map(clasePublica), total, pagina: q.pagina, porPagina: q.porPagina };
  }

  /** Materias del alumno en sus grupos con inscripción activa. */
  async misMaterias(usuarioId: number) {
    const alumno = await this.obtenerPorUsuario(usuarioId);
    const inscripciones = await this.inscripciones.find({
      where: { ...inscripcionVigente, alumnoId: alumno.id },
    });
    const recursadas = await clasesRecursadas(this.dataSource.manager, alumno.id);
    if (!inscripciones.length && !recursadas.length) return [];
    const grupoIds = [...new Set(inscripciones.map((insc) => insc.grupoId))];
    const clases = await this.grupoMaterias.find({
      where: [
        ...(grupoIds.length ? [{ grupoId: In(grupoIds) }] : []),
        ...(recursadas.length ? [{ id: In(recursadas) }] : []),
      ],
      order: { grupoId: 'ASC', materiaId: 'ASC' },
    });
    return clases.map(clasePublica);
  }
}
