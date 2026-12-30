import { ClaseEvaluacion, escalaDe, esRegimenNuevo, notaEnEscala, parcialesDe } from '../common/regimen-evaluacion';
import { recursaClase } from '../recursamientos/acceso-recursamiento';
import { clasesDeAlumno } from '../common/clases-alumno';
import { PaginacionDto } from '../common/paginacion.dto';
import { programarLimpieza } from '../archivos/archivo-limpieza.service';
import { basename } from 'path';
import { BitacoraAcademica } from '../entities/bitacora-academica.entity';
import { exigirGrupoVigente, inscripcionVigente } from '../common/contexto-academico';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { mimePorNombre } from '../common/tipos-archivo';
import { validarContenidoArchivo } from '../common/validar-archivo';
import { unlink } from 'fs/promises';
import { resolve } from 'path';
import { Actividad } from '../entities/actividad.entity';
import { Entrega } from '../entities/entrega.entity';
import { Material } from '../entities/material.entity';
import { GrupoMateria } from '../entities/grupo-materia.entity';
import { Inscripcion } from '../entities/inscripcion.entity';
import { Alumno } from '../entities/alumno.entity';
import { ParticipacionAsignatura } from '../entities/participacion-asignatura.entity';
import { AlumnosService } from '../alumnos/alumnos.service';
import { DocentesService } from '../docentes/docentes.service';
import { JwtUser } from '../common/current-user.decorator';
import {
  ActualizarActividadDto,
  CalificarEntregaDto,
  ConsultarClaseDto,
  CrearActividadDto,
  EntregarDto,
} from './actividades.dto';
import { ScopeService } from '../planteles/scope.service';
import { uploadsPath } from '../common/uploads-path';

async function limpiarArchivoFallido(archivo?: Express.Multer.File): Promise<void> {
  if (archivo?.path && resolve(archivo.path) === resolve(uploadsPath(), archivo.filename)) {
    await unlink(archivo.path).catch((): undefined => undefined);
  }
}

/** Bloquea solo la fila pedida; con las relaciones se bloquearían también docente, plantel, ciclo y roles. */
const bloqueoDeFila = { lock: { mode: 'pessimistic_write' }, loadEagerRelations: false } as const;

@Injectable()
export class ActividadesService {
  constructor(
    @InjectRepository(Actividad) private readonly actividades: Repository<Actividad>,
    @InjectRepository(Entrega) private readonly entregas: Repository<Entrega>,
    @InjectRepository(Material) private readonly materiales: Repository<Material>,
    @InjectRepository(GrupoMateria) private readonly grupoMaterias: Repository<GrupoMateria>,
    @InjectRepository(Inscripcion) private readonly inscripciones: Repository<Inscripcion>,
    private readonly alumnos: AlumnosService,
    private readonly docentes: DocentesService,
    private readonly scope: ScopeService,
    private readonly dataSource: DataSource,
  ) {}

  /** El maestro solo opera sobre sus grupos-materia; ADMINISTRATIVO y SUPERADMIN, sobre todos. */
  private async validarPropiedad(grupoMateriaId: number, user: JwtUser): Promise<GrupoMateria> {
    const gm = await this.grupoMaterias.findOne({ where: { id: grupoMateriaId } });
    if (!gm) throw new NotFoundException('Grupo-materia no encontrado');
    if (!gm.grupo.activo) throw new ForbiddenException('El grupo no está activo');
    exigirGrupoVigente(gm.grupo);
    if (!gm.materia.activo) throw new ConflictException('La materia no está activa');
    if (user.roles.includes('SUPERADMIN')) return gm;
    if (user.roles.includes('ADMINISTRATIVO')) {
      await this.scope.validarGestion(user, gm.grupo.plantelId);
      return gm;
    }
    const docente = await this.docentes.obtenerPorUsuario(user.sub);
    if (gm.docenteId !== docente.id) {
      throw new ForbiddenException('La materia no está asignada a este docente');
    }
    if (!gm.grupo.activo) throw new ForbiddenException('El grupo no está activo');
    return gm;
  }

  private async validarAlumnoEnGrupoMateria(grupoMateriaId: number, user: JwtUser, manager = this.dataSource.manager) {
    const alumno = await this.alumnos.obtenerPorUsuario(user.sub, manager);
    const gm = await manager.getRepository(GrupoMateria).findOne({ where: { id: grupoMateriaId } });
    if (!gm) throw new NotFoundException('Grupo-materia no encontrado');
    if (!gm.grupo.activo) throw new ForbiddenException('El grupo no está activo');
    exigirGrupoVigente(gm.grupo);
    const inscripcion = await manager.getRepository(Inscripcion).findOne({
      where: { ...inscripcionVigente, alumnoId: alumno.id, grupoId: gm.grupoId },
    });
    if (!inscripcion && !(await recursaClase(manager, user.sub, gm.id)))
      throw new ForbiddenException('El alumno no está inscrito en esta clase');
    return { alumno, gm };
  }

  async detalleClase(id: number, user: JwtUser) {
    const gm = await this.validarPropiedad(id, user);
    return {
      id: gm.id,
      regimenEvaluacion: gm.regimenEvaluacion, escalaMaxima: escalaDe(gm),
      grupo: { id: gm.grupo.id, nombre: gm.grupo.nombre, ciclo: { id: gm.grupo.cicloId, clave: gm.grupo.ciclo.clave } },
      materia: { id: gm.materiaId, clave: gm.materia.clave, nombre: gm.materia.nombre },
    };
  }
  async detalleActividad(id: number, user: JwtUser) {
    const actividad = await this.obtener(id);
    await this.validarPropiedad(actividad.grupoMateriaId, user);
    return {
      id: actividad.id,
      grupoMateriaId: actividad.grupoMateriaId,
      escalaMaxima: escalaDe(actividad.grupoMateria),
      titulo: actividad.titulo,
      descripcion: actividad.descripcion,
      tipo: actividad.tipo,
      parcial: actividad.parcial,
      ponderacion: actividad.ponderacion,
      fechaEntrega: actividad.fechaEntrega,
      activo: actividad.activo,
    };
  }
  async detalleMaterial(id: number, user: JwtUser) {
    const material = await this.materiales.findOneBy({ id });
    if (!material) throw new NotFoundException('Material no encontrado');
    await this.validarPropiedad(material.grupoMateriaId, user);
    return material;
  }
  async detalleEntrega(id: number, user: JwtUser) {
    const entrega = await this.entregas.findOne({ where: { id }, relations: { actividad: true } });
    if (!entrega) throw new NotFoundException('Entrega no encontrada');
    await this.validarPropiedad(entrega.actividad.grupoMateriaId, user);
    return this.proyectarEntrega(entrega, entrega.actividad.grupoMateria);
  }
  private notaEntrega(e: Entrega, clase: ClaseEvaluacion) {
    return { calificacion: e.calificacion === null ? null : notaEnEscala({ calificacion: e.calificacion, escalaMaxima: e.escalaMaxima }, clase),
      escalaMaxima: escalaDe(clase), calificacionOriginal: e.calificacion, escalaOriginal: e.escalaMaxima ?? 100 };
  }
  /** Respuestas explícitas: las relaciones cargadas incluyen datos personales que no se publican. */
  private proyectarActividad(a: Actividad) {
    const { id, regimenEvaluacion, grupoId, materiaId, grupo, materia } = a.grupoMateria;
    return {
      id: a.id,
      grupoMateriaId: a.grupoMateriaId,
      titulo: a.titulo,
      descripcion: a.descripcion,
      tipo: a.tipo,
      parcial: a.parcial,
      ponderacion: a.ponderacion,
      fechaEntrega: a.fechaEntrega,
      activo: a.activo,
      createdAt: a.createdAt,
      grupoMateria: {
        id,
        regimenEvaluacion,
        grupoId,
        materiaId,
        grupo: { id: grupo.id, nombre: grupo.nombre },
        materia: { id: materia.id, clave: materia.clave, nombre: materia.nombre },
      },
    };
  }
  private proyectarTarea(a: Actividad, entrega: Entrega | undefined) {
    return { ...this.proyectarActividad(a), entrega: entrega ? this.proyectarEntregaPropia(entrega, a.grupoMateria) : null };
  }
  private proyectarEntregaPropia(e: Entrega, clase: ClaseEvaluacion = {}) {
    return {
      id: e.id,
      actividadId: e.actividadId,
      alumnoId: e.alumnoId,
      estatus: e.estatus,
      ...this.notaEntrega(e, clase),
      comentarioAlumno: e.comentarioAlumno,
      respuestaTexto: e.respuestaTexto ?? null,
      comentarioDocente: e.comentarioDocente,
      fechaEntregado: e.fechaEntregado,
      archivoNombre: e.archivoNombre ?? null,
      archivoRuta: e.archivoRuta ? 'privado' : null,
    };
  }
  private proyectarEntrega(e: Entrega, clase: ClaseEvaluacion = {}) {
    return {
      ...this.proyectarEntregaPropia(e, clase),
      alumno: {
        id: e.alumno.id,
        matricula: e.alumno.matricula,
        usuario: { nombre: e.alumno.usuario.nombre, apellidoPaterno: e.alumno.usuario.apellidoPaterno },
      },
    };
  }
  async consultarActividades(id: number, q: ConsultarClaseDto, user: JwtUser) {
    await this.validarPropiedad(id, user);
    const qb = this.actividades
      .createQueryBuilder('a')
      .where('a.grupoMateriaId = :id', { id })
      .andWhere('a.activo = :activo', { activo: true });
    if (q.buscar?.trim())
      qb.andWhere("a.titulo LIKE :buscar ESCAPE '!'", {
        buscar: '%' + q.buscar.trim().replace(/[!%_[]/g, '!$&') + '%',
      });
    const [datos, total] = await qb
      .orderBy('a.id', 'DESC')
      .skip((q.pagina - 1) * q.porPagina)
      .take(q.porPagina)
      .getManyAndCount();
    return { datos, total, pagina: q.pagina, porPagina: q.porPagina };
  }
  async consultarMateriales(id: number, q: ConsultarClaseDto, user: JwtUser) {
    const gm = await this.grupoMaterias.findOneBy({ id });
    const gestiona =
      user.roles.some((r) => ['SUPERADMIN', 'ADMINISTRATIVO'].includes(r)) ||
      (user.roles.includes('MAESTRO') && gm?.docente?.usuarioId === user.sub);
    if (!gestiona && user.roles.includes('ALUMNO')) await this.validarAlumnoEnGrupoMateria(id, user);
    else await this.validarPropiedad(id, user);
    const qb = this.materiales.createQueryBuilder('m').where('m.grupoMateriaId = :id', { id });
    if (q.buscar?.trim())
      qb.andWhere("m.titulo LIKE :buscar ESCAPE '!'", {
        buscar: '%' + q.buscar.trim().replace(/[!%_[]/g, '!$&') + '%',
      });
    const [datos, total] = await qb
      .orderBy('m.id', 'DESC')
      .skip((q.pagina - 1) * q.porPagina)
      .take(q.porPagina)
      .getManyAndCount();
    return { datos, total, pagina: q.pagina, porPagina: q.porPagina };
  }
  async consultarEntregas(id: number, q: ConsultarClaseDto, user: JwtUser) {
    const actividad = await this.obtener(id);
    await this.validarPropiedad(actividad.grupoMateriaId, user);
    const [datos, total] = await this.entregas.findAndCount({
      where: { actividadId: id },
      order: { id: 'ASC' },
      skip: (q.pagina - 1) * q.porPagina,
      take: q.porPagina,
    });
    return { datos: datos.map((e) => this.proyectarEntrega(e, actividad.grupoMateria)), total, pagina: q.pagina, porPagina: q.porPagina };
  }

  /** Alumnos de la clase, inscritos o recursantes, que aún no entregan la actividad. */
  async alumnosSinEntrega(id: number, q: PaginacionDto, user: JwtUser) {
    const actividad = await this.obtener(id);
    const clase = await this.validarPropiedad(actividad.grupoMateriaId, user);
    const consulta = this.dataSource.getRepository(Alumno).createQueryBuilder('al');
    const existe = (entidad: typeof Inscripcion | typeof ParticipacionAsignatura | typeof Entrega, alias: string, condicion: string) =>
      `EXISTS (${consulta.subQuery().select('1').from(entidad, alias).where(`${alias}.alumno_id = al.id AND ${condicion}`).getQuery()})`;
    const [alumnos, total] = await consulta
      .innerJoin('al.usuario', 'u')
      .select(['al.id', 'al.matricula', 'u.id', 'u.nombre', 'u.apellidoPaterno'])
      .where('al.estatus = :alumnoActivo AND u.activo = :activo', { alumnoActivo: 'ACTIVO', activo: true })
      .andWhere(
        `(${existe(Inscripcion, 'i', 'i.grupo_id = :grupoId AND i.estatus = :activa')}
          OR ${existe(ParticipacionAsignatura, 'p', 'p.grupo_materia_id = :claseId AND p.estado = :activa')})`,
        { grupoId: clase.grupoId, claseId: clase.id, activa: 'ACTIVA' },
      )
      .andWhere(`NOT ${existe(Entrega, 'e', 'e.actividad_id = :id')}`, { id })
      .orderBy('al.matricula', 'ASC')
      .skip((q.pagina - 1) * q.porPagina)
      .take(q.porPagina)
      .getManyAndCount();
    return {
      datos: alumnos.map(({ id: alumnoId, matricula, usuario: { nombre, apellidoPaterno } }) => (
        { id: alumnoId, matricula, nombre, apellidoPaterno })),
      total, pagina: q.pagina, porPagina: q.porPagina,
    };
  }

  async listarPorGrupoMateria(grupoMateriaId: number, user: JwtUser) {
    if (user.roles.includes('ALUMNO')) await this.validarAlumnoEnGrupoMateria(grupoMateriaId, user);
    else await this.validarPropiedad(grupoMateriaId, user);
    const actividades = await this.actividades.find({
      where: { grupoMateriaId, activo: true },
      order: { fechaEntrega: 'ASC' },
    });
    return actividades.map((a) => this.proyectarActividad(a));
  }

  async crear(dto: CrearActividadDto, user: JwtUser) {
    const clase = await this.validarPropiedad(dto.grupoMateriaId, user);
    if (dto.parcial !== undefined && ![0,...parcialesDe(clase)].includes(dto.parcial)) throw new BadRequestException('Parcial no válido para la clase');
    return this.actividades.save(
      this.actividades.create({
        grupoMateriaId: dto.grupoMateriaId,
        titulo: dto.titulo,
        descripcion: dto.descripcion ?? null,
        tipo: dto.tipo ?? 'TAREA',
        parcial: dto.parcial ?? 1,
        ponderacion: dto.ponderacion ?? 0,
        fechaEntrega: dto.fechaEntrega ? new Date(dto.fechaEntrega) : null,
      }),
    );
  }

  async actualizar(id: number, dto: ActualizarActividadDto, user: JwtUser) {
    const referencia = await this.obtener(id);
    const clase = await this.validarPropiedad(referencia.grupoMateriaId, user);
    if (dto.parcial !== undefined && ![0,...parcialesDe(clase)].includes(dto.parcial)) throw new BadRequestException('Parcial no válido para la clase');
    return this.dataSource.transaction(async (manager) => {
      const actividades = manager.getRepository(Actividad);
      const actividad = await actividades.findOne({ where: { id }, ...bloqueoDeFila });
      if (!actividad) throw new NotFoundException('Actividad no encontrada');
      Object.assign(actividad, {
        titulo: dto.titulo ?? actividad.titulo,
        descripcion: dto.descripcion === undefined ? actividad.descripcion : dto.descripcion,
        tipo: dto.tipo ?? actividad.tipo,
        parcial: dto.parcial ?? actividad.parcial,
        ponderacion: dto.ponderacion ?? actividad.ponderacion,
        fechaEntrega:
          dto.fechaEntrega === undefined
            ? actividad.fechaEntrega
            : dto.fechaEntrega
              ? new Date(dto.fechaEntrega)
              : null,
      });
      const guardada = await actividades.save(actividad);
      return this.proyectarActividad({ ...guardada, grupoMateria: referencia.grupoMateria });
    });
  }

  async desactivar(id: number, user: JwtUser) {
    const actividad = await this.obtener(id);
    await this.validarPropiedad(actividad.grupoMateriaId, user);
    return this.dataSource.transaction(async (manager) => {
      const actividades = manager.getRepository(Actividad);
      const actual = await actividades.findOne({ where: { id }, ...bloqueoDeFila });
      if (!actual) throw new NotFoundException('Actividad no encontrada');
      await actividades.update(id, { activo: false });
      return { ok: true };
    });
  }

  async obtener(id: number) {
    const actividad = await this.actividades.findOne({ where: { id } });
    if (!actividad) throw new NotFoundException('Actividad no encontrada');
    return actividad;
  }

  // ---- Entregas ----
  async entregar(actividadId: number, user: JwtUser, dto: EntregarDto, archivo?: Express.Multer.File) {
    const reemplazo: { anterior: string | null } = { anterior: null };
    try {
      if (archivo) await validarContenidoArchivo(archivo);
      const resultado = await this.dataSource.transaction(async (manager) => {
        const actividad = await manager.getRepository(Actividad).findOne({ where: { id: actividadId }, ...bloqueoDeFila });
        if (!actividad) throw new NotFoundException('Actividad no encontrada');
        if (!actividad.activo) throw new ConflictException('La actividad ya no admite entregas');
        const { alumno, gm } = await this.validarAlumnoEnGrupoMateria(actividad.grupoMateriaId, user, manager);
        const entregas = manager.getRepository(Entrega);
        // Se localiza sin bloquear: en MySQL, bloquear una entrega inexistente reserva el hueco del índice
        // y dos envíos a actividades contiguas se bloquean entre sí.
        const existente = await entregas.findOne({
          where: { actividadId, alumnoId: alumno.id },
          select: { id: true },
          loadEagerRelations: false,
        });
        const previa = existente && (await entregas.findOne({ where: { id: existente.id }, ...bloqueoDeFila }));
        const entrega = previa ?? entregas.create({ actividadId, alumnoId: alumno.id });
        if (previa?.estatus === 'CALIFICADA') throw new ConflictException('Una entrega calificada no admite reentrega');
        if (dto.respuestaTexto !== undefined) {
          if (dto.respuestaTexto !== null && typeof dto.respuestaTexto !== 'string')
            throw new BadRequestException('La respuesta debe ser texto');
          const texto = dto.respuestaTexto?.trim() ?? '';
          if (texto.length > 3000) throw new BadRequestException('La respuesta admite hasta 3000 caracteres');
          entrega.respuestaTexto = texto || null;
        }
        if (!archivo && !entrega.archivoRuta && !entrega.respuestaTexto?.trim()) {
          throw new BadRequestException('Adjunta un archivo o escribe una respuesta de hasta 3000 caracteres');
        }
        entrega.comentarioAlumno = dto.comentario === undefined ? (entrega.comentarioAlumno ?? null) : dto.comentario;
        if (archivo) {
          reemplazo.anterior = previa?.archivoRuta ?? null;
          if (reemplazo.anterior) await programarLimpieza(manager, reemplazo.anterior);
          entrega.archivoNombre = archivo.originalname;
          entrega.archivoRuta = `/uploads/${archivo.filename}`;
        }
        const ahora = new Date();
        entrega.estatus = actividad.fechaEntrega !== null && ahora > actividad.fechaEntrega ? 'TARDE' : 'ENTREGADA';
        entrega.fechaEntregado = ahora;
        return this.proyectarEntregaPropia(await entregas.save(entrega), gm);
      });
      if (reemplazo.anterior && archivo) {
        const nombre = reemplazo.anterior.replace(/^\/uploads\//, '');
        if (nombre && !nombre.includes('/') && !nombre.includes('\\'))
          await unlink(resolve(uploadsPath(), nombre)).catch((): undefined => undefined);
      }
      return resultado;
    } catch (error) {
      await limpiarArchivoFallido(archivo);
      throw error;
    }
  }

  async entregasDeActividad(actividadId: number, user: JwtUser) {
    const actividad = await this.obtener(actividadId);
    await this.validarPropiedad(actividad.grupoMateriaId, user);
    const filas = await this.entregas.find({ where: { actividadId }, order: { fechaEntregado: 'ASC' } });
    return filas.map((e) => this.proyectarEntrega(e, actividad.grupoMateria));
  }

  async calificarEntrega(entregaId: number, dto: CalificarEntregaDto, user: JwtUser) {
    const entrega = await this.entregas.findOne({ where: { id: entregaId }, relations: { actividad: true } });
    if (!entrega) throw new NotFoundException('Entrega no encontrada');
    const clase = await this.validarPropiedad(entrega.actividad.grupoMateriaId, user);
    const escala = escalaDe(clase);
    if ((esRegimenNuevo(clase) && dto.escalaMaxima !== 10) || (dto.escalaMaxima !== undefined && dto.escalaMaxima !== escala)) throw new ConflictException(`Actualiza el cliente: esta entrega se califica en escala 0 a ${escala}`);
    if (!esRegimenNuevo(clase) && Math.abs(dto.calificacion * 100 - Math.round(dto.calificacion * 100)) > 1e-7) throw new BadRequestException('La entrega histórica admite hasta dos decimales');
    if (dto.calificacion < 0 || dto.calificacion > escala) throw new BadRequestException(`Calificación entre 0 y ${escala}`);
    return this.dataSource.transaction(async (manager) => {
      const entregas = manager.getRepository(Entrega);
      const actual = await entregas.findOne({ where: { id: entregaId }, ...bloqueoDeFila });
      if (!actual) throw new NotFoundException('Entrega no encontrada');
      const anterior = actual.calificacion, escalaAnterior = actual.escalaMaxima ?? 100;
      if (actual.calificacion === null || notaEnEscala({calificacion:actual.calificacion,escalaMaxima:actual.escalaMaxima},clase) !== dto.calificacion) {
        actual.calificacion = dto.calificacion; actual.escalaMaxima = escala;
      }
      actual.comentarioDocente = dto.comentario === undefined ? actual.comentarioDocente : dto.comentario;
      actual.estatus = 'CALIFICADA';
      const guardada = await entregas.save(actual);
      await manager.getRepository(BitacoraAcademica).insert({usuarioId:user.sub,plantelId:clase.grupo.plantelId,accion:'ENTREGA_CALIFICACION',entidadId:actual.id,detalle:JSON.stringify({anterior,escalaAnterior,nueva:guardada.calificacion,escalaNueva:guardada.escalaMaxima??100}),fecha:new Date()});
      return this.proyectarEntregaPropia(guardada, clase);
    });
  }

  /** Primero lo pendiente, por fecha límite; al final lo entregado, de lo más reciente a lo más antiguo. */
  async consultarMisTareas(user: JwtUser, q: ConsultarClaseDto) {
    const alumno = await this.alumnos.obtenerPorUsuario(user.sub);
    const clases = await clasesDeAlumno(this.dataSource.manager, alumno.id);
    const pagina = { pagina: q.pagina, porPagina: q.porPagina };
    if (!clases.length) return { datos: [], total: 0, ...pagina };
    const total = await this.actividades.countBy({ grupoMateriaId: In(clases), activo: true });
    const orden = await this.actividades
      .createQueryBuilder('a')
      .leftJoin(Entrega, 'e', 'e.actividad_id = a.id AND e.alumno_id = :alumnoId', { alumnoId: alumno.id })
      .select('a.id', 'id')
      .where('a.grupo_materia_id IN (:...clases) AND a.activo = :activo', { clases, activo: true })
      .orderBy('CASE WHEN e.id IS NULL THEN 0 ELSE 1 END', 'ASC')
      .addOrderBy('e.fecha_entregado', 'DESC')
      .addOrderBy('CASE WHEN a.fecha_entrega IS NULL THEN 1 ELSE 0 END', 'ASC')
      .addOrderBy('a.fecha_entrega', 'ASC')
      .addOrderBy('a.id', 'ASC')
      .offset((q.pagina - 1) * q.porPagina)
      .limit(q.porPagina)
      .getRawMany<{ id: number }>();
    const tareas = await this.tareasConEntrega(orden.map((fila) => fila.id), alumno.id);
    const porId = new Map(tareas.map((t) => [t.id, t]));
    return { datos: orden.flatMap((fila) => porId.get(fila.id) ?? []), total, ...pagina };
  }

  private async tareasConEntrega(ids: number[], alumnoId: number) {
    if (!ids.length) return [];
    const actividades = await this.actividades.find({ where: { id: In(ids) }, order: { fechaEntrega: 'ASC' } });
    const entregas = await this.entregas.find({ where: { alumnoId, actividadId: In(ids) }, loadEagerRelations: false });
    const porActividad = new Map(entregas.map((e) => [e.actividadId, e]));
    return actividades.map((a) => this.proyectarTarea(a, porActividad.get(a.id)));
  }

  async siguientePendiente(id:number,user:JwtUser){
    const actividad=await this.obtener(id);
    await this.validarPropiedad(actividad.grupoMateriaId,user);
    const pendiente=await this.entregas.findOne({where:{actividadId:id,calificacion:IsNull()},select:{id:true},order:{id:'ASC'},loadEagerRelations:false});
    return {id:pendiente?.id??null};
  }

  async tareaAlumno(id:number,user:JwtUser){
    const actividad=await this.obtener(id);
    if(!actividad.activo)throw new NotFoundException('La actividad ya no está disponible');
    const {alumno}=await this.validarAlumnoEnGrupoMateria(actividad.grupoMateriaId,user);
    const entrega=await this.entregas.findOne({where:{alumnoId:alumno.id,actividadId:id},loadEagerRelations:false});
    return this.proyectarTarea(actividad,entrega??undefined);
  }

  /** Tareas del alumno autenticado con el estado de su entrega. */
  async misTareas(user: JwtUser) {
    const alumno = await this.alumnos.obtenerPorUsuario(user.sub);
    const clases = await clasesDeAlumno(this.dataSource.manager, alumno.id);
    if (!clases.length) return [];
    const actividades = await this.actividades.find({
      where: { grupoMateriaId: In(clases), activo: true },
      select: { id: true },
      loadEagerRelations: false,
    });
    return this.tareasConEntrega(actividades.map((a) => a.id), alumno.id);
  }

  // ---- Materiales ----
  async subirMaterial(grupoMateriaId: number, titulo: string, archivo: Express.Multer.File | undefined, user: JwtUser) {
    try {
      if (!archivo) throw new BadRequestException('Selecciona un archivo');
      await validarContenidoArchivo(archivo);
      await this.validarPropiedad(grupoMateriaId, user);
      return await this.materiales.save(
        this.materiales.create({
          grupoMateriaId,
          titulo: titulo || archivo.originalname,
          archivoNombre: archivo.originalname,
          archivoRuta: `/uploads/${archivo.filename}`,
          mime: mimePorNombre(archivo.originalname),
          tamanoKb: Math.round(archivo.size / 1024),
        }),
      );
    } catch (error) {
      await limpiarArchivoFallido(archivo);
      throw error;
    }
  }

  async actualizarMaterial(id: number, titulo: string, user: JwtUser) {
    const material = await this.materiales.findOneBy({ id });
    if (!material) throw new NotFoundException('Material no encontrado');
    await this.validarPropiedad(material.grupoMateriaId, user);
    if (!titulo.trim() || titulo.trim().length > 150) throw new BadRequestException('Título entre 1 y 150 caracteres');
    await this.materiales.update(id, { titulo: titulo.trim() });
    return { ok: true };
  }

  async eliminarMaterial(id: number, user: JwtUser) {
    const material = await this.materiales.findOneBy({ id });
    if (!material) throw new NotFoundException('Material no encontrado');
    const gm = await this.validarPropiedad(material.grupoMateriaId, user);
    await this.dataSource.transaction(async (manager) => {
      const actual = await manager
        .getRepository(Material)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!actual) throw new NotFoundException('Material ya retirado');
      await programarLimpieza(manager, actual.archivoRuta);
      await manager.getRepository(Material).delete(id);
      await manager
        .getRepository(BitacoraAcademica)
        .insert({
          usuarioId: user.sub,
          plantelId: gm.grupo.plantelId,
          accion: 'MATERIAL_RETIRADO',
          entidadId: id,
          detalle: `grupoMateriaId=${gm.id}`,
          fecha: new Date(),
        });
    });
    if (/^\/uploads\/[^/\\]+$/.test(material.archivoRuta))
      await unlink(resolve(uploadsPath(), basename(material.archivoRuta))).catch(() => undefined);
    return { ok: true };
  }

  async materialesDeGrupoMateria(grupoMateriaId: number, user: JwtUser) {
    if (user.roles.includes('ALUMNO')) await this.validarAlumnoEnGrupoMateria(grupoMateriaId, user);
    else await this.validarPropiedad(grupoMateriaId, user);
    return this.materiales.find({ where: { grupoMateriaId }, order: { createdAt: 'DESC' } });
  }
}
