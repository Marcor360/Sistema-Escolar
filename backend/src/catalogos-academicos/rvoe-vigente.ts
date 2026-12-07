import { EntityManager, In } from 'typeorm';
import { Grupo, PeriodoAcademico, RvoeVersion } from '../entities';

export async function reconocimientosPorGrupo(m: EntityManager, grupos: Grupo[]) {
  const carreras = [...new Set(grupos.flatMap((g) => (g.carreraId ? [g.carreraId] : [])))];
  const numeros = new Map<number, string>();
  if (!carreras.length) return numeros;
  const periodos = await m.findBy(PeriodoAcademico, {
    id: In(grupos.flatMap((g) => (g.periodoAcademicoId ? [g.periodoAcademicoId] : []))),
  });
  const fechas = new Map(periodos.map((p) => [p.id, p.fechaInicio]));
  const versiones = await m.find(RvoeVersion, {
    where: { carreraId: In(carreras) },
    order: { desde: 'DESC' },
  });
  const originales = await m
    .createQueryBuilder()
    .from('sep_iua_publicaciones', 'p')
    .innerJoin('sep_iua_v2_rvoe', 'r', 'r.lote=p.lote AND r.no_rvoe=p.no_rvoe')
    .select('p.carrera_id', 'carrera')
    .addSelect('p.no_rvoe', 'numero')
    .addSelect('r.fecha_rvoe', 'fecha')
    .where('p.carrera_id IN (:...carreras)', { carreras })
    .getRawMany<{ carrera: number; numero: string; fecha: Date | string }>();
  for (const g of grupos) {
    if (!g.carreraId) continue;
    const fecha = (g.periodoAcademicoId && fechas.get(g.periodoAcademicoId)) || g.ciclo.fechaInicio;
    const v = versiones.find((v) => v.carreraId === g.carreraId && v.desde <= fecha);
    const original = originales.find((o) => Number(o.carrera) === g.carreraId);
    const desde =
      original?.fecha instanceof Date ? original.fecha.toISOString().slice(0, 10) : original?.fecha;
    if (v) numeros.set(g.id, v.numero);
    else if (original && desde && desde <= fecha) numeros.set(g.id, original.numero);
  }
  return numeros;
}
export async function rvoeDeGrupo(m: EntityManager, grupo: Grupo) {
  return (await reconocimientosPorGrupo(m, [grupo])).get(grupo.id) ?? null;
}
