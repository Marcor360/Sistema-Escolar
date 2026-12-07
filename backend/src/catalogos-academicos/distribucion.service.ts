import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { BitacoraAcademica, CarreraPlan, DistribucionPlan, Materia } from '../entities';
import { JwtUser } from '../common/current-user.decorator';
import { ScopeService } from '../planteles/scope.service';
import { distribucionDelPeriodo } from './materias-del-periodo';
import { PeriodoAcademico } from '../entities/periodo-academico.entity';
import { DistribucionDto } from './distribucion.dto';

export function validarDistribucion(dto: DistribucionDto) {
  const periodos = new Map(dto.materias.map((m) => [m.materiaId, m.periodo]));
  if (!dto.modalidad.trim() || !dto.fuente.trim() || periodos.size !== dto.materias.length)
    throw new ConflictException('Indica modalidad, programa autorizado y materias sin duplicados');
  for (const m of dto.materias) {
    if (m.periodo > dto.duracion || m.requisitos.some((id) => (periodos.get(id) ?? Infinity) >= m.periodo))
      throw new ConflictException('Revisa la duración y las materias requeridas de periodos anteriores');
  }
}

@Injectable()
export class DistribucionService {
  constructor(
    private readonly ds: DataSource,
    private readonly scope: ScopeService,
  ) {}

  private async carrera(manager: EntityManager, id: number, user: JwtUser, bloquear = false) {
    const carrera = await manager.findOne(CarreraPlan, {
      where: { id },
      ...(bloquear && { lock: { mode: 'pessimistic_write' as const } }),
    });
    if (!carrera) throw new NotFoundException('Carrera no encontrada');
    await this.scope.validarGestion(user, carrera.plantelId);
    return carrera;
  }
  private publicadas(manager: EntityManager, id: number) {
    return manager
      .getRepository(Materia)
      .createQueryBuilder('m')
      .innerJoin('sep_iua_malla', 'v', 'v.materia_id=m.id')
      .where('v.carrera_id=:id', { id })
      .orderBy('m.nombre', 'ASC')
      .getMany();
  }
  async obtener(id: number, user: JwtUser) {
    await this.carrera(this.ds.manager, id, user);
    const plan = await this.ds.manager.findOneBy(DistribucionPlan, { carreraId: id });
    const oficiales = await this.publicadas(this.ds.manager, id);
    const ids = plan?.materias.map((m) => m.materiaId) ?? [];
    const catalogo =
      oficiales.length || !ids.length ? oficiales : await this.ds.manager.findBy(Materia, { id: In(ids) });
    return { plan, catalogo, publicado: oficiales.length > 0 };
  }
  async previstas(id: number, user: JwtUser) {
    const periodo = await this.ds.manager.findOneBy(PeriodoAcademico, { id });
    if (!periodo) throw new NotFoundException('Periodo no encontrado');
    await this.scope.validarGestion(user, periodo.plantelId);
    const { materias } = await distribucionDelPeriodo(this.ds.manager, periodo);
    const ids = materias.filter((m) => m.tipo === 'OBLIGATORIA').map((m) => m.materiaId);
    return this.ds.manager.find(Materia, {
      where: { id: In(ids) },
      select: { id: true, nombre: true, clave: true },
      order: { clave: 'ASC' },
    });
  }
  async guardar(id: number, dto: DistribucionDto, user: JwtUser) {
    validarDistribucion(dto);
    return this.ds.transaction(async (m) => {
      const carrera = await this.carrera(m, id, user, true);
      const anterior = await m.findOneBy(DistribucionPlan, { carreraId: id });
      if (!carrera.activo || (anterior?.revision ?? 0) !== dto.revision)
        throw new ConflictException('El plan está inactivo o cambió. Vuelve a cargarlo');
      const oficiales = await this.publicadas(m, id);
      const ids = dto.materias.map((a) => a.materiaId);
      const permitidas = oficiales.length ? oficiales : await m.findBy(Materia, { id: In(ids) });
      const activas = new Set(permitidas.filter((a) => a.activo).map((a) => a.id));
      if (ids.some((materia) => !activas.has(materia)))
        throw new ConflictException('Selecciona materias activas del plan');
      const plan = await m.save(DistribucionPlan, { ...dto, carreraId: id, revision: dto.revision + 1 });
      await m.insert(BitacoraAcademica, {
        usuarioId: user.sub,
        plantelId: carrera.plantelId,
        entidadId: id,
        accion: 'DISTRIBUCION_PLAN',
        detalle: dto.fuente,
        fecha: new Date(),
      });
      return plan;
    });
  }
}
