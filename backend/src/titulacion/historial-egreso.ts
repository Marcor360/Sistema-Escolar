import { EntityManager, In } from 'typeorm';
import {
  Calificacion,
  CalificacionRecursamiento,
  GrupoMateria,
  Inscripcion,
  ParticipacionAsignatura,
  PeriodoCalificacion,
} from '../entities';
import { resultadoEvaluacion, escalaDe } from '../common/regimen-evaluacion';
import { boletaPublicable } from '../reportes/publicacion-boleta';

function indexar<T>(filas: readonly T[], clave: (fila: T) => number): Map<number, T[]> {
  const mapa = new Map<number, T[]>();
  for (const fila of filas) {
    const id = clave(fila);
    const grupo = mapa.get(id) ?? [];
    grupo.push(fila);
    mapa.set(id, grupo);
  }
  return mapa;
}

export async function historialEgreso(m: EntityManager, alumnoId: number) {
  const inscripciones = await m.find(Inscripcion, { where: { alumnoId }, order: { id: 'ASC' } });
  const intentos = await m.find(ParticipacionAsignatura, { where: { alumnoId }, order: { id: 'ASC' } });
  const grupos = inscripciones.map((i) => i.grupoId);
  const clases = await m.find(GrupoMateria, {
    where: [{ grupoId: In(grupos) }, { id: In(intentos.map((p) => p.grupoMateriaId)) }],
    order: { id: 'ASC' },
  });
  const notas = await m.find(Calificacion, {
    where: { alumnoId },
    loadEagerRelations: false,
    order: { id: 'ASC' },
  });
  const recuperaciones = await m.find(CalificacionRecursamiento, {
    where: { participacionId: In(intentos.map((p) => p.id)) },
    order: { id: 'ASC' },
  });
  const periodos = await m.find(PeriodoCalificacion, {
    where: { grupoMateriaId: In(clases.map((c) => c.id)) },
    loadEagerRelations: false,
  });
  const inscripcionesPorGrupo = indexar(inscripciones, i => i.grupoId);
  const notasPorClase = indexar(notas, n => n.grupoMateriaId);
  const intentosPorClase = indexar(intentos, p => p.grupoMateriaId);
  const recuperacionesPorIntento = indexar(recuperaciones, n => n.participacionId);
  const periodosPorClase = indexar(periodos, p => p.grupoMateriaId);
  const fila = (
    c: GrupoMateria,
    registros: typeof notas | typeof recuperaciones,
    intento: number,
    estado: string,
  ) => ({
    claseId: c.id,
    materia: c.materia.clave,
    nombre: c.materia.nombre,
    creditos: Number(c.materia.creditos),
    carreraPlanId: c.grupo.carreraId,
    ciclo: c.grupo.ciclo.clave,
    grupo: c.grupo.nombre,
    intento,
    estado,
    resultado: resultadoEvaluacion(registros, c),
    escala: escalaDe(c),
    publicada: boletaPublicable(
      [c],
      registros.map((n) => ({ grupoMateriaId: c.id, parcial: n.parcial })),
      periodosPorClase.get(c.id) ?? [],
    ),
    notas: registros.map((n) => ({ parcial: n.parcial, calificacion: n.calificacion, escala: n.escalaMaxima })),
  });
  const materias = clases.flatMap((c) => {
    const inscripcion = inscripcionesPorGrupo.get(c.grupoId)?.[0];
    const filas = inscripcion
      ? [
          fila(
            c,
            notasPorClase.get(c.id) ?? [],
            0,
            inscripcion.estatus,
          ),
        ]
      : [];
    for (const p of intentosPorClase.get(c.id) ?? [])
      filas.push(
        fila(
          c,
          recuperacionesPorIntento.get(p.id) ?? [],
          p.intento,
          p.estado,
        ),
      );
    return filas;
  });
  return {
    inscripciones: inscripciones.map((i) => ({
      id: i.id,
      grupo: i.grupo.nombre,
      ciclo: i.grupo.ciclo.clave,
      estado: i.estatus,
    })),
    materias,
  };
}
export type HistorialEgreso = Awaited<ReturnType<typeof historialEgreso>>;

/** Egresos previos registraban BAJA al cerrar la inscripción. Una nota definitiva publicada conserva su valor académico. */
export function materiaCursada(fila: HistorialEgreso['materias'][number]) {
  return fila.estado !== 'BAJA' || (fila.intento === 0 && fila.publicada && fila.resultado !== null);
}
