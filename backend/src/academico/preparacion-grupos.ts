import { EntityManager, In } from 'typeorm';
import { DistribucionPeriodo, Grupo, GrupoMateria, Inscripcion, MateriaContexto, MateriaCurricular } from '../entities';
export interface PreparacionGrupo {
  asignadas: number; sinDocente: number; inscritos: number;
  esperadas: number | null; pendientes: number | null;
  criterio?: 'OBLIGATORIAS';
}
export function contarObligatorias(materias: readonly MateriaCurricular[], asignadasValidas: ReadonlySet<number>) {
  const obligatorias = new Set(materias.filter(m => m.tipo === 'OBLIGATORIA').map(m => m.materiaId));
  return { esperadas: obligatorias.size, pendientes: [...obligatorias].filter(id => !asignadasValidas.has(id)).length, criterio: 'OBLIGATORIAS' as const };
}

/** Solo recibe grupos autorizados. Consultas por página, sin datos de alumnos ni N+1. */
export async function preparacionDeGrupos(manager: EntityManager, grupos: Grupo[]): Promise<Map<number, PreparacionGrupo>> {
  const resultado = new Map<number, PreparacionGrupo>();
  if (!grupos.length) return resultado;
  const ids = grupos.map(g=>g.id);
  const periodos = [...new Set(grupos.flatMap(g => g.periodoAcademicoId ? [g.periodoAcademicoId] : []))];
  const [materias, inscritos, contextos, copias] = await Promise.all([
    manager.getRepository(GrupoMateria).createQueryBuilder('gm').leftJoin('gm.docente','d').leftJoin('d.usuario','u')
      .select('gm.grupo_id','grupo').addSelect('COUNT(*)','asignadas')
      .addSelect("SUM(CASE WHEN gm.docente_id IS NULL OR d.estatus <> 'ACTIVO' OR u.activo = :inactivo THEN 1 ELSE 0 END)",'sinDocente')
      .where('gm.grupo_id IN (:...ids)',{ids,inactivo:false}).groupBy('gm.grupo_id').getRawMany<{grupo:number;asignadas:string;sinDocente:string}>(),
    manager.getRepository(Inscripcion).createQueryBuilder('i').select('i.grupo_id','grupo').addSelect('COUNT(*)','inscritos')
      .where('i.grupo_id IN (:...ids) AND i.estatus = :estatus',{ids,estatus:'ACTIVA'}).groupBy('i.grupo_id').getRawMany<{grupo:number;inscritos:string}>(),
    manager.getRepository(Grupo).createQueryBuilder('g')
      .innerJoin(MateriaContexto,'mc','mc.periodo_academico_id = g.periodo_academico_id AND mc.activo = :activo',{activo:true})
      .innerJoin('mc.materia','m','m.activo = :activo',{activo:true})
      .leftJoin(GrupoMateria,'gm','gm.grupo_id = g.id AND gm.materia_id = mc.materia_id')
      .select('g.id','grupo').addSelect('COUNT(*)','esperadas').addSelect('SUM(CASE WHEN gm.id IS NULL THEN 1 ELSE 0 END)','pendientes')
      .where('g.id IN (:...ids)',{ids}).groupBy('g.id').getRawMany<{grupo:number;esperadas:string;pendientes:string}>(),
    periodos.length ? manager.findBy(DistribucionPeriodo, { periodoAcademicoId: In(periodos) }) : Promise.resolve([]),
  ]);
  const porPeriodo = new Map(copias.map(c => [c.periodoAcademicoId, c]));
  const gruposConCopia = grupos.filter(g => g.periodoAcademicoId && porPeriodo.has(g.periodoAcademicoId)).map(g => g.id);
  const asignadasValidas = new Map<number, Set<number>>();
  if (gruposConCopia.length) {
    const filas = await manager.getRepository(GrupoMateria).createQueryBuilder('gm')
      .innerJoin('gm.grupo','g')
      .innerJoin(MateriaContexto,'mc','mc.periodo_academico_id = g.periodo_academico_id AND mc.materia_id = gm.materia_id AND mc.activo = :activo',{activo:true})
      .innerJoin('mc.materia','m','m.activo = :activo',{activo:true})
      .select('gm.grupo_id','grupo').addSelect('gm.materia_id','materiaId')
      .where('gm.grupo_id IN (:...ids)',{ids:gruposConCopia}).getRawMany<{grupo:number|string;materiaId:number|string}>();
    for (const f of filas) {
      const idsMateria = asignadasValidas.get(Number(f.grupo)) ?? new Set<number>();
      idsMateria.add(Number(f.materiaId));
      asignadasValidas.set(Number(f.grupo), idsMateria);
    }
  }
  const porMaterias=new Map(materias.map(m=>[Number(m.grupo),m])), porInscritos=new Map(inscritos.map(i=>[Number(i.grupo),i])), porContextos=new Map(contextos.map(c=>[Number(c.grupo),c]));
  for(const g of grupos){
    const m=porMaterias.get(g.id), i=porInscritos.get(g.id), c=porContextos.get(g.id);
    const copia = g.periodoAcademicoId ? porPeriodo.get(g.periodoAcademicoId) : undefined;
    const curricular = copia ? contarObligatorias(copia.materias, asignadasValidas.get(g.id) ?? new Set<number>()) :
      { esperadas: g.periodoAcademicoId ? Number(c?.esperadas ?? 0) : null, pendientes: g.periodoAcademicoId ? Number(c?.pendientes ?? 0) : null };
    resultado.set(g.id,{asignadas:Number(m?.asignadas ?? 0),sinDocente:Number(m?.sinDocente ?? 0),inscritos:Number(i?.inscritos ?? 0),...curricular});
  }
  return resultado;
}
