import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { esConflictoUnico } from '../academico/conflictos';
import { exigirGrupoConfigurable, inscripcionVigente } from '../common/contexto-academico';
import { JwtUser } from '../common/current-user.decorator';
import { exigirCambios } from '../common/exigir-cambios';
import { Docente, Grupo, GrupoMateria, HorarioClase, Inscripcion, ParticipacionAsignatura, Plantel, Salon } from '../entities';
import { ScopeService } from '../planteles/scope.service';
import { bloquearHorariosDelCiclo, exigirSinChoques } from './choques-horario';
import { ActualizarSalonDto, HorarioDto, SalonDto } from './horarios.dto';
import { aHora, aMinutos } from './reglas-horario';

@Injectable()
export class HorariosService {
  constructor(private readonly ds: DataSource, private readonly scope: ScopeService) {}

  // ---- Salones ----
  async listarSalones(plantelId: number, user: JwtUser) {
    await this.scope.validarGestion(user, plantelId);
    return this.ds.getRepository(Salon).find({ where: { plantelId }, order: { nombre: 'ASC' } });
  }

  async crearSalon(dto: SalonDto, user: JwtUser) {
    await this.scope.validarGestion(user, dto.plantelId);
    if (!await this.ds.getRepository(Plantel).existsBy({ id: dto.plantelId, activo: true })) throw new ConflictException('El plantel no está activo');
    const salones = this.ds.getRepository(Salon);
    return this.conNombreUnico(() => salones.save(salones.create({ ...dto, capacidad: dto.capacidad ?? null })));
  }

  async actualizarSalon(id: number, dto: ActualizarSalonDto, user: JwtUser) {
    const salones = this.ds.getRepository(Salon);
    const salon = await salones.findOneBy({ id });
    if (!salon) throw new NotFoundException('Salón no encontrado');
    await this.scope.validarGestion(user, salon.plantelId);
    exigirCambios(dto);
    return this.conNombreUnico(() => this.ds.transaction(async (manager) => {
      const actual = await manager.getRepository(Salon).findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (dto.activo === false && await this.salonEnUso(manager, id)) {
        throw new ConflictException('El salón tiene clases programadas; cámbialas de salón antes de desactivarlo');
      }
      return manager.getRepository(Salon).save({ ...actual, ...dto });
    }));
  }

  // ---- Horario semanal ----
  async consultarGrupo(grupoId: number, user: JwtUser) {
    const grupo = await this.ds.getRepository(Grupo).findOneBy({ id: grupoId });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    await this.scope.validarGestion(user, grupo.plantelId);
    return this.sesiones({ grupoId });
  }

  /** Clases vigentes propias: las que imparte el docente y las que cursa el alumno, con recursamientos. */
  async consultarPropio(user: JwtUser) {
    if (user.roles.includes('MAESTRO')) {
      const docente = await this.ds.getRepository(Docente).findOneBy({ usuarioId: user.sub, estatus: 'ACTIVO' });
      if (!docente) throw new ForbiddenException('No tienes expediente docente activo');
      return this.sesiones({ docenteId: docente.id, soloVigentes: true });
    }
    const alumno = { usuarioId: user.sub, ...inscripcionVigente.alumno };
    const [inscripciones, recursamientos] = await Promise.all([
      this.ds.getRepository(Inscripcion).findBy({ ...inscripcionVigente, alumno }),
      this.ds.getRepository(ParticipacionAsignatura).findBy({ estado: 'ACTIVA', alumno }),
    ]);
    const clases = await this.ds.getRepository(GrupoMateria).find({
      select: { id: true }, loadEagerRelations: false,
      where: { grupoId: In(inscripciones.map((i) => i.grupoId)) },
    });
    return this.sesiones({
      claseIds: [...clases.map((c) => c.id), ...recursamientos.map((r) => r.grupoMateriaId)],
      soloVigentes: true,
    });
  }

  async guardar(dto: HorarioDto, user: JwtUser, id?: number) {
    const inicioMinuto = aMinutos(dto.inicio), finMinuto = aMinutos(dto.fin);
    if (finMinuto <= inicioMinuto) throw new BadRequestException('La hora de fin debe ser posterior a la de inicio');
    const clase = await this.claseEditable(dto.grupoMateriaId, user);
    const horarioId = await this.ds.transaction(async (manager) => {
      await bloquearHorariosDelCiclo(manager, clase.grupo.cicloId);
      const actual = await manager.getRepository(GrupoMateria).findOneBy({ id: clase.id });
      if (!actual) throw new NotFoundException('Clase no encontrada');
      exigirGrupoConfigurable(actual.grupo);
      const horarios = manager.getRepository(HorarioClase);
      if (id && !await horarios.existsBy({ id, grupoMateriaId: clase.id })) throw new NotFoundException('Horario no encontrado en esta clase');
      const salonId = dto.salonId ?? null;
      if (salonId !== null) await this.exigirSalonDisponible(manager, salonId, actual.grupo.plantelId);
      const datos = { grupoMateriaId: clase.id, salonId, diaSemana: dto.diaSemana, inicioMinuto, finMinuto };
      await exigirSinChoques(manager, { ...datos, cicloId: actual.grupo.cicloId, grupoId: actual.grupoId, docenteId: actual.docenteId }, id);
      return (await horarios.save({ ...(id ? { id } : {}), ...datos })).id;
    });
    return (await this.sesiones({ id: horarioId }))[0];
  }

  async eliminar(id: number, user: JwtUser) {
    const horario = await this.ds.getRepository(HorarioClase).findOneBy({ id });
    if (!horario) throw new NotFoundException('Horario no encontrado');
    const clase = await this.claseEditable(horario.grupoMateriaId, user);
    return this.ds.transaction(async (manager) => {
      await bloquearHorariosDelCiclo(manager, clase.grupo.cicloId);
      const actual = await manager.getRepository(GrupoMateria).findOneByOrFail({ id: clase.id });
      exigirGrupoConfigurable(actual.grupo);
      await manager.getRepository(HorarioClase).delete(id);
      return { ok: true };
    });
  }

  private async claseEditable(id: number, user: JwtUser) {
    const clase = await this.ds.getRepository(GrupoMateria).findOneBy({ id });
    if (!clase) throw new NotFoundException('Clase no encontrada');
    await this.scope.validarGestion(user, clase.grupo.plantelId);
    exigirGrupoConfigurable(clase.grupo);
    return clase;
  }

  private async exigirSalonDisponible(manager: EntityManager, id: number, plantelId: number) {
    const salon = await manager.getRepository(Salon).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!salon || salon.plantelId !== plantelId) throw new ConflictException('El salón no pertenece al plantel del grupo');
    if (!salon.activo) throw new ConflictException('El salón no está activo');
  }

  private salonEnUso(manager: EntityManager, salonId: number) {
    return manager.getRepository(HorarioClase).existsBy({
      salonId, grupoMateria: { grupo: { activo: true, ciclo: { estado: In(['PREPARACION', 'ACTIVO']) } } },
    });
  }

  private async conNombreUnico<T>(guardar: () => Promise<T>): Promise<T> {
    try { return await guardar(); }
    catch (error) {
      if (esConflictoUnico(error)) throw new ConflictException('Ya existe un salón con ese nombre en el plantel');
      throw error;
    }
  }

  private async sesiones(filtro: { id?: number; grupoId?: number; docenteId?: number; claseIds?: number[]; soloVigentes?: boolean }) {
    if (filtro.claseIds?.length === 0) return [];
    const qb = this.ds.getRepository(HorarioClase).createQueryBuilder('h')
      .innerJoinAndSelect('h.grupoMateria', 'gm').innerJoinAndSelect('gm.grupo', 'g').innerJoinAndSelect('gm.materia', 'm')
      .leftJoinAndSelect('gm.docente', 'd').leftJoinAndSelect('d.usuario', 'u').leftJoinAndSelect('h.salon', 's');
    if (filtro.id) qb.andWhere('h.id = :id', { id: filtro.id });
    if (filtro.grupoId) qb.andWhere('gm.grupo_id = :grupo', { grupo: filtro.grupoId });
    if (filtro.docenteId) qb.andWhere('gm.docente_id = :docente', { docente: filtro.docenteId });
    if (filtro.claseIds) qb.andWhere('gm.id IN (:...clases)', { clases: filtro.claseIds });
    if (filtro.soloVigentes) {
      qb.innerJoin('g.ciclo', 'c').innerJoin('g.plantel', 'p')
        .andWhere('g.activo = :si AND c.activo = :si AND p.activo = :si AND m.activo = :si', { si: true });
    }
    const filas = await qb.orderBy('h.dia_semana', 'ASC').addOrderBy('h.inicio_minuto', 'ASC').addOrderBy('h.id', 'ASC').getMany();
    return filas.map((h) => ({
      id: h.id, grupoMateriaId: h.grupoMateriaId, diaSemana: h.diaSemana,
      inicio: aHora(h.inicioMinuto), fin: aHora(h.finMinuto),
      materia: h.grupoMateria.materia.nombre, grupo: h.grupoMateria.grupo.nombre,
      docente: h.grupoMateria.docente?.usuario.nombreCompleto ?? null,
      salonId: h.salonId, salon: h.salon?.nombre ?? null,
    }));
  }
}
