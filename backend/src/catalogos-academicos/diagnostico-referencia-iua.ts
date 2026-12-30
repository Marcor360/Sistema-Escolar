export interface CarreraReferencia { idCarrera: number; nombre: string; nivel: string }
export interface AsignaturaReferencia { idCarrera: number; idAsignatura: number; clave: string; nombre: string }
export interface RelacionReferencia { idCarrera: number; idAsignatura: number; campus: string | null; plan: string; rvoe: string; plantelId: number | null; nivelId: number | null }
export interface PublicacionReferencia { idCarrera: number; carreraId: number; rvoe: string; campus: string | null }
export interface MallaReferencia { carreraId: number; materiaId: number; idAsignatura: number; clave: string; activa: boolean }
export interface PropuestaReferencia { idCarrera: number; filaCampus: number; rvoe: string; plan: string; estado: string }
interface DistribucionReferencia { carreraId: number; revision: number; materias: readonly { materiaId: number }[] }

const normalizar = (valor: string) => valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
const claveMateria = (idCarrera: number, idAsignatura: number) => `${idCarrera}:${idAsignatura}`;
const agrupar = <T>(filas: readonly T[], clave: (fila: T) => number) => {
  const grupos = new Map<number, T[]>();
  for (const fila of filas) { const id = clave(fila); const grupo = grupos.get(id) ?? []; grupo.push(fila); grupos.set(id, grupo); }
  return grupos;
};

/** Coincidencias informativas entre carreras distintas, nunca equivalencias autorizadas. */
function candidatos(asignaturas: readonly AsignaturaReferencia[]) {
  const grupos = new Map<string, AsignaturaReferencia[]>();
  for (const a of asignaturas) {
    for (const [tipo, valor] of [['NOMBRE', normalizar(a.nombre)], ['CLAVE', normalizar(a.clave)]] as const) {
      if (!valor) continue;
      const id = tipo + ':' + valor;
      const grupo = grupos.get(id) ?? []; grupo.push(a); grupos.set(id, grupo);
    }
  }
  return [...grupos].flatMap(([id, filas]) => {
    if (new Set(filas.map(a => a.idCarrera)).size < 2) return [];
    return [{ criterio: id.startsWith('CLAVE:') ? 'CLAVE' : 'NOMBRE', coincidencia: id.slice(id.indexOf(':') + 1), asignaturas: filas }];
  });
}

export function diagnosticarReferencia(datos: {
  lote: string; archivo: string; carreras: CarreraReferencia[]; asignaturas: AsignaturaReferencia[];
  programas: RelacionReferencia[]; publicaciones: PublicacionReferencia[]; malla: MallaReferencia[];
  distribuciones: DistribucionReferencia[]; propuestas: PropuestaReferencia[];
}) {
  const { carreras, asignaturas, programas, publicaciones, malla, distribuciones, propuestas } = datos;
  const asigPorCarrera = agrupar(asignaturas, a => a.idCarrera);
  const proPorCarrera = agrupar(programas, a => a.idCarrera);
  const mallaPorPlan = agrupar(malla, a => a.carreraId);
  const pubPorCarrera = new Map(publicaciones.map(p => [p.idCarrera, p]));
  const distribucionPorPlan = new Map(distribuciones.map(d => [d.carreraId, d]));
  const referencias = new Set(asignaturas.map(a => claveMateria(a.idCarrera, a.idAsignatura)));
  const relaciones = new Set(programas.map(a => claveMateria(a.idCarrera, a.idAsignatura)));
  const porPrograma = carreras.map(c => {
    const asig = asigPorCarrera.get(c.idCarrera) ?? [];
    const relacionesPlan = proPorCarrera.get(c.idCarrera) ?? [];
    const pub = pubPorCarrera.get(c.idCarrera);
    const mallaPlan = pub ? mallaPorPlan.get(pub.carreraId) ?? [] : [];
    const distribucion = pub ? distribucionPorPlan.get(pub.carreraId) : undefined;
    const distribuidas = new Set(distribucion?.materias.map(m => m.materiaId) ?? []);
    const mallaPorAsignatura = new Map(mallaPlan.map(m => [m.idAsignatura, m]));
    const clavePorAsignatura = new Map(asig.map(a => [a.idAsignatura, a.clave]));
    const contexto = new Map(relacionesPlan.map(r => [JSON.stringify([r.campus, r.plan, r.rvoe]), {
      campus: r.campus, plan: r.plan, rvoe: r.rvoe, plantelId: r.plantelId, nivelId: r.nivelId,
    }]));
    const porClave = new Map<string, number[]>();
    for (const a of asig) { const ids = porClave.get(a.clave) ?? []; ids.push(a.idAsignatura); porClave.set(a.clave, ids); }
    const clavesDuplicadas = [...porClave].filter(([, ids]) => ids.length > 1).map(([clave, ids]) => ({ clave, ids }));
    const sinRelacion = asig.filter(a => !relaciones.has(claveMateria(a.idCarrera, a.idAsignatura))).map(a => a.idAsignatura);
    const sinCampus = relacionesPlan.filter(r => !r.campus).map(r => r.idAsignatura);
    const sinMalla = pub ? relacionesPlan.filter(r => !mallaPorAsignatura.has(r.idAsignatura)).map(r => r.idAsignatura) : [];
    const claveDiferente = mallaPlan.filter(m => clavePorAsignatura.get(m.idAsignatura) !== m.clave).map(m => m.idAsignatura);
    const sinDistribuir = pub ? mallaPlan.filter(m => !m.activa || !distribuidas.has(m.materiaId)).map(m => m.idAsignatura) : [];
    const materiaIds = new Set(mallaPlan.map(m => m.materiaId));
    const ajenas = [...distribuidas].filter(id => !materiaIds.has(id));
    return { ...c, asignaturas: asig.length, relaciones: relacionesPlan.length, contextos: [...contexto.values()],
      publicacion: pub ?? null, revision: distribucion?.revision ?? null, materiasPublicadas: mallaPlan.length,
      sinRelacion, sinCampus, sinMalla, claveDiferente, sinDistribuir, ajenas, clavesDuplicadas,
      contextoInconsistente: contexto.size > 1 || (!!pub && relacionesPlan.some(r => r.campus !== pub.campus || r.rvoe !== pub.rvoe)) };
  });
  return {
    lote: datos.lote, archivo: datos.archivo, institucion: '20401',
    conteos: { carreras: carreras.length, asignaturas: asignaturas.length, programas: programas.length, publicaciones: publicaciones.length, propuestas: propuestas.length },
    referenciaDocumentada: { carreras: 22, asignaturas: 957, programas: 957, propuestas: 3 },
    faltantesReferencia: programas.filter(r => !referencias.has(claveMateria(r.idCarrera, r.idAsignatura))),
    porPrograma, candidatos: candidatos(asignaturas), propuestas,
  };
}
