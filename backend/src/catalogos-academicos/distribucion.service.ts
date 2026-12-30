import { leerDistribucion, plantillaDistribucion } from './distribucion-excel';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { BitacoraAcademica, CarreraPlan, DistribucionPlan, DistribucionPlanHistorial, Materia } from '../entities';
import { JwtUser } from '../common/current-user.decorator';
import { ScopeService } from '../planteles/scope.service';
import { distribucionDelPeriodo } from './materias-del-periodo';
import { PeriodoAcademico } from '../entities/periodo-academico.entity';
import { PaginacionDto } from '../common/paginacion.dto';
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

export function exigirMallaCompleta(oficiales: readonly { id: number }[], ids: readonly number[]) {
  const seleccion = new Set(ids);
  if (oficiales.some(m => !seleccion.has(m.id)))
    throw new ConflictException('La distribución debe incluir todas las materias de la malla publicada');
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
    await this.scope.validarGestion(user, carrera.plantelId, manager);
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
  async historial(id: number, q: PaginacionDto, user: JwtUser) {
    if (user.portal === 'MOVIL') throw new ForbiddenException('Consulta administrativa');
    await this.carrera(this.ds.manager, id, user);
    const [datos, total] = await this.ds.manager.findAndCount(DistribucionPlanHistorial, {
      where: { carreraId: id },
      select: { carreraId: true, revision: true, duracion: true, modalidad: true, periodicidad: true, fuente: true, usuarioId: true, fecha: true },
      order: { revision: 'DESC' }, skip: (q.pagina - 1) * q.porPagina, take: q.porPagina,
    });
    return { datos, total, pagina: q.pagina, porPagina: q.porPagina };
  }
  async revision(id: number, revision: number, user: JwtUser) {
    if (user.portal === 'MOVIL') throw new ForbiddenException('Consulta administrativa');
    await this.carrera(this.ds.manager, id, user);
    const fila = await this.ds.manager.findOneBy(DistribucionPlanHistorial, { carreraId: id, revision });
    if (!fila) throw new NotFoundException('No existe una copia conservada de esta revisión');
    return fila;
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
  async plantillaExcel(id:number,user:JwtUser) {
    const {plan,catalogo}=await this.obtener(id,user);
    return plantillaDistribucion(id,plan,catalogo);
  }
  async previewExcel(id:number,buffer:Buffer,nombre:string,user:JwtUser) {
    const carrera=await this.carrera(this.ds.manager,id,user);
    const {dto,referencias}=await leerDistribucion(buffer,nombre,id);
    validarDistribucion(dto);
    const anterior=await this.ds.manager.findOneBy(DistribucionPlan,{carreraId:id});
    if(!carrera.activo||(anterior?.revision??0)!==dto.revision)throw new ConflictException('El plan cambió. Descarga una plantilla actualizada');
    const oficiales=await this.publicadas(this.ds.manager,id);
    const catalogo=oficiales.length?oficiales:await this.ds.manager.findBy(Materia,{id:In(dto.materias.map(f=>f.materiaId))});
    const mapa=new Map(catalogo.map(m=>[m.id,m]));
    const errores=referencias.filter(r=>!mapa.get(r.materiaId)?.activo||mapa.get(r.materiaId)?.clave!==r.clave);
    if(errores.length)throw new ConflictException(errores.slice(0,100).map(r=>'Materias fila '+r.fila+': clave o ID no corresponde al plan activo'));
    const ids=new Set(dto.materias.map(m=>m.materiaId));
    exigirMallaCompleta(oficiales, [...ids]);
    return {plan:dto,catalogo:catalogo.filter(m=>ids.has(m.id)).map(m=>({id:m.id,clave:m.clave,nombre:m.nombre})),total:dto.materias.length};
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
      exigirMallaCompleta(oficiales, ids);
      const permitidas = oficiales.length ? oficiales : await m.findBy(Materia, { id: In(ids) });
      const activas = new Set(permitidas.filter((a) => a.activo).map((a) => a.id));
      if (ids.some((materia) => !activas.has(materia)))
        throw new ConflictException('Selecciona materias activas del plan');
      const plan = await m.save(DistribucionPlan, { ...dto, carreraId: id, revision: dto.revision + 1 });
      await m.insert(DistribucionPlanHistorial, {
        carreraId: id, revision: plan.revision, duracion: plan.duracion,
        modalidad: plan.modalidad, periodicidad: plan.periodicidad, fuente: plan.fuente,
        materias: plan.materias, usuarioId: user.sub, fecha: new Date(),
      });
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
