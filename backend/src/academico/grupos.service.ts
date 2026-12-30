import { clasePublica } from '../common/clase-publica';
import { exigirMateriaPeriodoIua } from '../catalogos-academicos/regla-iua';
import { cargarMateriasDelGrupo } from '../catalogos-academicos/materias-del-periodo';
import { exigirMateriaDePlan } from '../catalogos-academicos/publicacion-iua.service';
import { preparacionDeGrupos } from './preparacion-grupos';
import { ParticipacionAsignatura, CupoRecursamiento } from '../entities/participacion-asignatura.entity';
import { validarContextoGrupo } from '../catalogos-academicos/contexto-grupo';
import { exigirCambios } from '../common/exigir-cambios';
import { esMaestroRestringido, exigirConsultaAcademica } from '../common/politica-acceso';
import { BitacoraAcademica } from '../entities/bitacora-academica.entity';
import { exigirGrupoConfigurable, grupoVigente } from '../common/contexto-academico';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Like, In, Repository } from 'typeorm';
import { CicloEscolar } from '../entities/ciclo-escolar.entity';
import { Plantel } from '../entities/plantel.entity';
import { Materia } from '../entities/materia.entity';
import { Grupo } from '../entities/grupo.entity';
import { GrupoMateria } from '../entities/grupo-materia.entity';
import { Inscripcion } from '../entities/inscripcion.entity';
import { Docente } from '../entities/docente.entity';
import { Calificacion } from '../entities/calificacion.entity';
import { Actividad } from '../entities/actividad.entity';
import { Material } from '../entities/material.entity';
import { UsuarioPlantel } from '../entities/usuario-plantel.entity';
import { DocentesService } from '../docentes/docentes.service';
import { JwtUser } from '../common/current-user.decorator';
import { ScopeService } from '../planteles/scope.service';
import { ActualizarGrupoDto, AsignarMateriaDto, GrupoDto, ListarGruposDto } from './academico.dto';
import { bloquearHorariosDelCiclo, exigirDocenteDisponible } from '../horarios/choques-horario';
import { esConflictoUnico } from './conflictos';
@Injectable()
export class GruposService {
 constructor(@InjectRepository(CicloEscolar) private readonly ciclos: Repository<CicloEscolar>,
@InjectRepository(Materia) private readonly materias: Repository<Materia>,
@InjectRepository(Grupo) private readonly grupos: Repository<Grupo>,
@InjectRepository(GrupoMateria) private readonly grupoMaterias: Repository<GrupoMateria>,
@InjectRepository(Inscripcion) private readonly inscripciones: Repository<Inscripcion>,
@InjectRepository(Calificacion) private readonly calificaciones: Repository<Calificacion>,
@InjectRepository(Actividad) private readonly actividades: Repository<Actividad>,
@InjectRepository(Material) private readonly materiales: Repository<Material>,
private readonly docentes: DocentesService,
private readonly scope: ScopeService,
@InjectRepository(UsuarioPlantel) private readonly usuarioPlanteles: Repository<UsuarioPlantel>,
private readonly dataSource: DataSource) {}
async listarGrupos(user: JwtUser, query: ListarGruposDto) {
    const pagina = query.pagina || 1;
    const porPagina = query.porPagina || 10;
    const maestroPuro = esMaestroRestringido(user);
    const planteles = maestroPuro ? null : await this.scope.resolverFiltro(user, query.plantelId);
    const puedeVerInactivos = user.roles.includes('ADMINISTRATIVO') || user.roles.includes('SUPERADMIN');
    const docente = maestroPuro ? await this.docentes.obtenerPorUsuario(user.sub) : null;
    const grupoMateriaIds = docente
      ? await this.grupoMaterias.find({ where: { docenteId: docente.id } })
      : [];
    const gruposDocente = [...new Set(grupoMateriaIds.map((gm) => gm.grupoId))];
    if (maestroPuro && gruposDocente.length === 0) return { datos: [], total: 0, pagina, porPagina };
    const [datos, total] = await this.grupos.findAndCount({
      where: {
        tipo: 'REGULAR',
        ...(maestroPuro ? { id: In(gruposDocente), ...(query.plantelId && {plantelId:query.plantelId}) } : {}),
        ...(query.nivelId ? { nivelId: query.nivelId } : {}),
        ...(query.carreraId ? { carreraId: query.carreraId } : {}),
        ...(query.periodoAcademicoId ? { periodoAcademicoId: query.periodoAcademicoId } : {}),
        ...(query.buscar ? { nombre: Like(`%${query.buscar}%`) } : {}),
        ...(query.cicloId ? { cicloId: query.cicloId } : query.periodoAcademicoId && query.inactivos && puedeVerInactivos ? {} : { ciclo: { activo: true }, plantel: { activo: true } }),
        ...(planteles === null ? {} : { plantelId: In(planteles) }),
        ...(query.inactivos && puedeVerInactivos ? {} : { activo: true }),
      },
      order: { id: 'DESC' },
      skip: (pagina - 1) * porPagina,
      take: porPagina,
    });
    return { datos, total, pagina, porPagina };
  }

async listarPreparacion(user: JwtUser, query: ListarGruposDto) {
  const pagina = await this.listarGrupos(user,query);
  const resumen = await preparacionDeGrupos(this.dataSource.manager,pagina.datos);
  return {...pagina,datos:pagina.datos.map(g=>({...g,preparacion:resumen.get(g.id)!}))};
}

async obtenerGrupo(id: number, user: JwtUser) {
 const grupo = await this.grupos.findOne({where:{id,tipo:'REGULAR'}});
 if(!grupo) throw new NotFoundException('Grupo no encontrado');
 await this.scope.validarGestion(user,grupo.plantelId);
 return grupo;
}

async crearGrupo(dto: GrupoDto, user: JwtUser) {
    await this.scope.validarGestion(user, dto.plantelId);
    const ciclo = await this.ciclos.findOne({ where: { id: dto.cicloId } });
    if (!ciclo || ciclo.estado === 'CERRADO' || ciclo.estado === 'EN_CIERRE') throw new ConflictException('Selecciona un ciclo activo o en preparación');
    const plantel = await this.dataSource.getRepository(Plantel).findOne({ where: { id: dto.plantelId, activo: true } });
    if (!plantel) throw new ConflictException('El plantel no está activo');
    try {
      return await this.dataSource.transaction(async (manager) => {
        const sede = await manager.getRepository(Plantel).findOne({ where: { id: dto.plantelId }, lock: { mode: 'pessimistic_write' } });
        if (!sede?.activo) throw new ConflictException('El plantel no está activo');
        await validarContextoGrupo(manager, dto);
        const repo = manager.getRepository(Grupo);
        const grupo = await repo.save(repo.create(dto));
        if (dto.periodoAcademicoId) await cargarMateriasDelGrupo(manager,grupo.id,dto.periodoAcademicoId);
        return grupo;
      });
    } catch (error) {
      if (esConflictoUnico(error)) throw new ConflictException('Ya existe un grupo con ese nombre en el ciclo');
      throw error;
    }
  }

async actualizarGrupo(id: number, dto: ActualizarGrupoDto, user: JwtUser) {
    const grupo = await this.grupos.findOne({ where: { id } });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    await this.scope.validarGestion(user, grupo.plantelId);
    if (grupo.tipo === 'ESPECIAL') throw new ConflictException('Gestiona este grupo desde Programas especiales');
    exigirCambios(dto);
    if (dto.cicloId !== undefined && dto.cicloId !== grupo.cicloId) {
      throw new ConflictException('El ciclo del grupo es inmutable; crea un grupo en el ciclo de destino');
    }
    if ((dto.grado !== undefined && dto.grado !== grupo.grado) || (dto.turno !== undefined && dto.turno !== grupo.turno)) {
      const inscritos = await this.inscripciones.count({ where: { grupoId: id } });
      if (inscritos) throw new ConflictException('No puedes cambiar grado o turno de un grupo con inscripciones');
    }
    if (['nivelId', 'carreraId', 'periodoAcademicoId'].some((campo) => Object.prototype.hasOwnProperty.call(dto, campo)) || (dto.grado !== undefined && dto.grado !== grupo.grado) || (dto.turno !== undefined && dto.turno !== grupo.turno)) {
      return this.dataSource.transaction(async (manager) => {
        await manager.getRepository(Plantel).findOne({ where: { id: grupo.plantelId }, lock: { mode: 'pessimistic_write' } });
        const repo = manager.getRepository(Grupo);
        const actual = await repo.findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (await manager.getRepository(Inscripcion).existsBy({ grupoId: id }) || await manager.getRepository(ParticipacionAsignatura).existsBy({ grupoMateria: { grupoId: id } })) throw new ConflictException('No puedes cambiar el contexto académico de un grupo con historial de inscripciones o recursamientos');
        await validarContextoGrupo(manager, { ...actual, ...dto });
        await repo.update(id, dto);
        return repo.findOneBy({ id });
      });
    }
    try {
      await this.grupos.update(id, dto);
    } catch (error) {
      if (esConflictoUnico(error)) throw new ConflictException('Ya existe un grupo con ese nombre en el ciclo');
      throw error;
    }
    return this.grupos.findOne({ where: { id } });
  }

async eliminarGrupo(id: number, user: JwtUser) {
    return this.dataSource.transaction(async (manager) => {
      const grupos = manager.getRepository(Grupo);
      const grupo = await grupos.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!grupo) throw new NotFoundException('Grupo no encontrado');
      await this.scope.validarGestion(user, grupo.plantelId, manager);
      if (grupo.tipo === 'ESPECIAL') throw new ConflictException('Cierra o cancela el programa especial conservando su historial');
      const inscripcionesActivas = await manager.getRepository(Inscripcion).count({
        where: { grupoId: id, estatus: 'ACTIVA' },
      });
      if (await manager.getRepository(ParticipacionAsignatura).count({ where: { grupoMateria: { grupoId: id }, estado: 'ACTIVA' } })) throw new ConflictException('Da de baja los recursamientos activos antes de cerrar el grupo');
      if (inscripcionesActivas > 0) {
        throw new ConflictException(
          `El grupo tiene ${inscripcionesActivas} inscripción(es) activa(s); dalas de baja antes de eliminar el grupo`,
        );
      }
      await grupos.update(id, { activo: false });
      return { ok: true };
    });
  }

/** Selector operativo paginado: mantiene alcance de maestro aun con roles financieros. */
async clasesParaSeleccion(user: JwtUser, query: ListarGruposDto) {
    exigirConsultaAcademica(user);
    const planteles = await this.scope.plantelesDe(user);
    const docenteId = esMaestroRestringido(user) ? (await this.docentes.obtenerPorUsuario(user.sub)).id : null;
    if (planteles?.length === 0) return { datos: [], total: 0, pagina: query.pagina, porPagina: query.porPagina };
    const qb = this.grupoMaterias.createQueryBuilder('gm').innerJoinAndSelect('gm.grupo','g')
      .innerJoinAndSelect('g.ciclo','c').innerJoinAndSelect('g.plantel','p').innerJoinAndSelect('gm.materia','m')
      .leftJoinAndSelect('g.nivel','nivel').leftJoinAndSelect('g.carrera','carrera').leftJoinAndSelect('g.periodoAcademico','periodoAcademico')
      .where('g.activo = :si AND c.activo = :si AND p.activo = :si AND m.activo = :si',{ si: true });
    if (planteles !== null) qb.andWhere('g.plantel_id IN (:...planteles)',{ planteles });
    if (docenteId !== null) qb.andWhere('gm.docente_id = :docenteId',{ docenteId });
    if (query.plantelId) { await this.scope.validarGestion(user,query.plantelId); qb.andWhere('g.plantel_id = :plantelId',{ plantelId: query.plantelId }); }
    if (query.cicloId) qb.andWhere('g.ciclo_id = :cicloId',{ cicloId: query.cicloId });
    if (query.buscar) qb.andWhere('(g.nombre LIKE :buscar OR m.nombre LIKE :buscar OR m.clave LIKE :buscar OR p.nombre LIKE :buscar)',{ buscar: `%${query.buscar}%` });
    const [datos,total] = await qb.orderBy('g.nombre','ASC').addOrderBy('gm.id','ASC').skip((query.pagina-1)*query.porPagina).take(query.porPagina).getManyAndCount();
    return { datos,total,pagina: query.pagina,porPagina: query.porPagina };
  }

async listarGrupoMaterias(user: JwtUser) {
    const planteles = await this.scope.plantelesDe(user);
    const docenteId = esMaestroRestringido(user)
      ? (await this.docentes.obtenerPorUsuario(user.sub)).id
      : null;
    if (planteles?.length === 0) return [];
    return this.grupoMaterias.find({
      where: {
        grupo: { activo: true, ciclo: { activo: true }, plantel: { activo: true }, ...(planteles === null ? {} : { plantelId: In(planteles) }) },
        materia: { activo: true },
        ...(docenteId === null ? {} : { docenteId }),
      },
      order: { grupoId: 'ASC' },
    });
  }

async materiasDeGrupo(grupoId: number, user: JwtUser) {
    await this.validarAccesoGrupo(grupoId, user);
    if (esMaestroRestringido(user)) {
      const docente = await this.docentes.obtenerPorUsuario(user.sub);
      return (await this.grupoMaterias.find({ where: { grupoId, docenteId: docente.id } })).map(clasePublica);
    }
    return (await this.grupoMaterias.find({ where: { grupoId } })).map(clasePublica);
  }

async asignarMateria(grupoId: number, dto: AsignarMateriaDto, user: JwtUser) {
    const grupo = await this.grupos.findOne({ where: { id: grupoId } });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    await this.scope.validarGestion(user, grupo.plantelId);
    if (grupo.tipo === 'ESPECIAL') throw new ConflictException('Asigna materias desde Programas especiales');
    if (!grupo.activo) throw new ConflictException('No se puede asignar una materia a un grupo inactivo');
    exigirGrupoConfigurable(grupo);
    const materia = await this.materias.findOne({ where: { id: dto.materiaId, activo: true } });
    if (!materia) throw new ConflictException('La materia no está activa');
    const duplicado = await this.grupoMaterias.findOne({
      where: { grupoId, materiaId: dto.materiaId },
    });
    if (duplicado) throw new ConflictException('La materia ya está asignada a este grupo');
    if (dto.docenteId !== undefined) {
      const docente = await this.docentes.obtener(dto.docenteId, user);
      if (docente.estatus !== 'ACTIVO' || !docente.usuario.activo) throw new ConflictException('El docente no está activo');
      {
        const asignacion = await this.usuarioPlanteles.findOne({
          where: { usuarioId: docente.usuarioId, plantelId: grupo.plantelId, activo: true },
        });
        if (!asignacion) throw new ForbiddenException('El docente no está asignado al plantel del grupo');
      }
    }
    try {
      return await this.dataSource.transaction(async (manager) => {
        if (dto.docenteId !== undefined) {
          const actual = await manager.getRepository(Docente).findOne({ where: { id: dto.docenteId }, lock: { mode: 'pessimistic_write' } });
          if (!actual || actual.estatus !== 'ACTIVO' || !actual.usuario.activo) throw new ConflictException('El docente no está activo');
          if (!await manager.getRepository(UsuarioPlantel).findOneBy({ usuarioId: actual.usuarioId, plantelId: grupo.plantelId, activo: true })) throw new ConflictException('El docente ya no está asignado al plantel');
        }
        const actualGrupo=await manager.getRepository(Grupo).findOne({where:{id:grupoId},loadEagerRelations:false,lock:{mode:'pessimistic_write'}});
        if(!actualGrupo?.activo||actualGrupo.carreraId!==grupo.carreraId||actualGrupo.periodoAcademicoId!==grupo.periodoAcademicoId||actualGrupo.plantelId!==grupo.plantelId||actualGrupo.cicloId!==grupo.cicloId||actualGrupo.tipo!==grupo.tipo)throw new ConflictException('El contexto del grupo cambió; vuelve a consultar');
        await exigirMateriaDePlan(manager,actualGrupo.carreraId,dto.materiaId);
        await exigirMateriaPeriodoIua(manager,actualGrupo,dto.materiaId);
        const repositorio = manager.getRepository(GrupoMateria);
        return repositorio.save(repositorio.create({ grupoId, materiaId: dto.materiaId, docenteId: dto.docenteId ?? null }));
      });
    } catch (error) {
      if (esConflictoUnico(error)) throw new ConflictException('La materia ya está asignada a este grupo');
      throw error;
    }
  }

async asignarDocente(grupoMateriaId: number, docenteId: number, user: JwtUser) {
    const gm = await this.grupoMaterias.findOne({ where: { id: grupoMateriaId } });
    if (!gm) throw new NotFoundException('Asignación grupo-materia no encontrada');
    await this.validarAccesoGrupo(gm.grupoId, user);
    if (gm.grupo.tipo === 'ESPECIAL') throw new ConflictException('Gestiona docentes desde Programas especiales');
    exigirGrupoConfigurable(gm.grupo);
    if (!gm.materia.activo) throw new ConflictException('La materia no está activa');
    const docente = await this.docentes.obtener(docenteId, user);
    if (docente.estatus !== 'ACTIVO' || !docente.usuario.activo) throw new ConflictException('El docente no está activo');
    {
      const asignacion = await this.usuarioPlanteles.findOne({
        where: { usuarioId: docente.usuarioId, plantelId: gm.grupo.plantelId, activo: true },
      });
      if (!asignacion) throw new ForbiddenException('El docente no está asignado al plantel del grupo');
    }
    return this.dataSource.transaction(async (manager) => {
      await bloquearHorariosDelCiclo(manager, gm.grupo.cicloId);
      const actual = await manager.getRepository(Docente).findOne({ where: { id: docenteId }, lock: { mode: 'pessimistic_write' } });
      if (!actual || actual.estatus !== 'ACTIVO' || !actual.usuario.activo) throw new ConflictException('El docente no está activo');
      if (!await manager.getRepository(UsuarioPlantel).findOneBy({ usuarioId: actual.usuarioId, plantelId: gm.grupo.plantelId, activo: true })) throw new ConflictException('El docente ya no está asignado al plantel');
      await exigirDocenteDisponible(manager, { id: gm.id, grupoId: gm.grupoId, cicloId: gm.grupo.cicloId }, docenteId);
      await manager.getRepository(GrupoMateria).update({ id: grupoMateriaId }, { docenteId });
      await manager.getRepository(BitacoraAcademica).insert({ usuarioId: user.sub, plantelId: gm.grupo.plantelId, accion: 'DOCENTE_REASIGNADO', entidadId: grupoMateriaId, detalle: `anteriorDocenteId=${gm.docenteId ?? 'sin asignar'}; docenteId=${docenteId}`, fecha: new Date() });
      return { ...gm, docenteId, docente: actual };
    });
  }

async eliminarGrupoMateria(id: number, user: JwtUser) {
    const gm = await this.grupoMaterias.findOne({ where: { id } });
    if (!gm) throw new NotFoundException('Asignación grupo-materia no encontrada');
    await this.scope.validarGestion(user, gm.grupo.plantelId);
    if (gm.grupo.tipo === 'ESPECIAL') throw new ConflictException('Las asignaturas especiales conservan su historial; gestiona el programa');

    if (await this.dataSource.getRepository(ParticipacionAsignatura).countBy({ grupoMateriaId: id }) || await this.dataSource.getRepository(CupoRecursamiento).countBy({ grupoMateriaId: id })) throw new ConflictException('La clase tiene recursamientos o cupo autorizado; conserva su historial');
    const [calificaciones, actividades, materiales] = await Promise.all([
      this.calificaciones.count({ where: { grupoMateriaId: id } }),
      this.actividades.count({ where: { grupoMateriaId: id } }),
      this.materiales.count({ where: { grupoMateriaId: id } }),
    ]);
    const bloqueos: string[] = [];
    if (calificaciones > 0) bloqueos.push(`${calificaciones} calificación(es)`);
    if (actividades > 0) bloqueos.push(`${actividades} actividad(es)`);
    if (materiales > 0) bloqueos.push(`${materiales} material(es)`);
    if (bloqueos.length > 0) {
      throw new ConflictException(`No se puede quitar la materia: tiene ${bloqueos.join(', ')} asociados`);
    }
    await this.grupoMaterias.delete(id);
    return { ok: true };
  }

async validarAccesoGrupo(grupoId: number, user: JwtUser): Promise<void> {
    const grupo = await this.grupos.findOne({ where: { id: grupoId } });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    if (!esMaestroRestringido(user)) {
      await this.scope.validarGestion(user, grupo.plantelId);
      return;
    }
    const docente = await this.docentes.obtenerPorUsuario(user.sub);
    const asignacion = await this.grupoMaterias.findOne({ where: { grupoId, docenteId: docente.id } });
    if (!asignacion) throw new ForbiddenException('El grupo no está asignado a este docente');
    if (!grupo.activo) throw new ForbiddenException('El grupo no está activo');
  }

async misGrupos(usuarioId: number) {
    const docente = await this.docentes.obtenerPorUsuario(usuarioId);
    const asignaciones = await this.grupoMaterias.find({ where: { docenteId: docente.id } });
    return asignaciones.filter((gm) => grupoVigente(gm.grupo) && gm.materia.activo).map(clasePublica);
  }
}
