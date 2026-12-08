import { createHash } from 'crypto';
import { EntityManager, In } from 'typeorm';
import { Inscripcion, Materia, PeriodoAcademico } from '../entities';
import { distribucionDelPeriodo } from '../catalogos-academicos/materias-del-periodo';
import { acreditaIua, ReglaIua, reglaIua, resultadoIuaValido } from '../catalogos-academicos/regla-iua';
import { HistorialEgreso, historialEgreso, materiaCursada } from '../titulacion/historial-egreso';
import { evaluarOrigenReinscripcion } from './evaluacion-reinscripcion';

export interface SeriacionPendiente {
  materiaId: number;
  materia: string;
  requisitoId: number;
  requisito: string;
}

export function acreditaRequisito(filas: HistorialEgreso['materias'], regla: ReglaIua | null): boolean {
  const cursadas = filas.filter(materiaCursada);
  const definitivas = cursadas.filter(f => f.publicada && f.resultado !== null && (f.intento === 0 || f.estado === 'FINALIZADA'));
  const valida = (f: HistorialEgreso['materias'][number]) => regla
    ? resultadoIuaValido(regla, f.resultado, f.escala)
    : f.resultado !== null && Number.isFinite(f.resultado) && [10,100].includes(f.escala) && f.resultado >= 0 && f.resultado <= f.escala;
  return definitivas.length === cursadas.length && definitivas.every(valida) &&
    definitivas.filter(f => regla ? acreditaIua(regla, f.resultado, f.escala) : f.resultado! >= f.escala * 0.6).length === 1;
}

/** La seriación utiliza la distribución efectiva del destino, sin acreditar equivalencias por inferencia. */
export async function evaluarDestinoReinscripcion(m: EntityManager, origen: Inscripcion, destino: PeriodoAcademico) {
  const base = await evaluarOrigenReinscripcion(m, origen);
  const plan = await distribucionDelPeriodo(m, destino);
  const relaciones = plan.materias.filter(f => f.tipo === 'OBLIGATORIA' && f.requisitos.length)
    .flatMap(f => f.requisitos.map(requisitoId => ({ materiaId: f.materiaId, requisitoId })))
    .sort((a,b) => a.materiaId-b.materiaId || a.requisitoId-b.requisitoId);
  if (!relaciones.length) return { ...base, seriaciones: [] as SeriacionPendiente[] };
  const ids = [...new Set(relaciones.flatMap(f => [f.materiaId, f.requisitoId]))];
  const [materias, historial, regla] = await Promise.all([
    m.findBy(Materia, { id: In(ids) }),
    historialEgreso(m, origen.alumnoId),
    reglaIua(m, destino.carreraId),
  ]);
  const porId = new Map(materias.map(f => [f.id,f]));
  const porClave = new Map<string, HistorialEgreso['materias']>();
  for (const f of historial.materias.filter(f => f.carreraPlanId === destino.carreraId)) {
    const filas = porClave.get(f.materia) ?? [];
    filas.push(f); porClave.set(f.materia, filas);
  }
  const estados = relaciones.map(f => {
    const requisito = porId.get(f.requisitoId);
    const acreditada = !!requisito && acreditaRequisito(porClave.get(requisito.clave) ?? [], regla);
    return { ...f, acreditada };
  });
  const seriaciones = estados.filter(f => !f.acreditada).map(f => ({
    materiaId: f.materiaId, materia: porId.get(f.materiaId)?.nombre ?? 'Materia por conciliar',
    requisitoId: f.requisitoId, requisito: porId.get(f.requisitoId)?.nombre ?? 'Requisito por conciliar',
  }));
  const academicoHash = createHash('sha256').update(JSON.stringify({ origen: base.academicoHash, revision: plan.revision, estados })).digest('hex');
  return { ...base, seriaciones, academicoHash };
}
