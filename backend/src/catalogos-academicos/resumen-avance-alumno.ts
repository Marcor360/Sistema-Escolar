export type EstadoMateriaAlumno =
  'ACREDITADA' | 'EN_CURSO' | 'NO_ACREDITADA' | 'POR_CURSAR' | 'PENDIENTE' | 'POR_CONCILIAR' | 'SIN_REGLA';

export interface MateriaResumenAlumno {
  codigoEstado: EstadoMateriaAlumno;
  creditos: number | null;
}
export function resumenAvanceAlumno(materias: MateriaResumenAlumno[], oficial: boolean) {
  const total = materias.length;
  const conteos: Record<EstadoMateriaAlumno, number> = {
    ACREDITADA: 0, EN_CURSO: 0, NO_ACREDITADA: 0, POR_CURSAR: 0,
    PENDIENTE: 0, POR_CONCILIAR: 0, SIN_REGLA: 0,
  };
  for (const m of materias) conteos[m.codigoEstado]++;
  const creditosConocidos = total > 0 && materias.every(m => m.creditos !== null && Number.isFinite(m.creditos) && m.creditos >= 0);
  const sumar = (filas: MateriaResumenAlumno[]) => Math.round(filas.reduce((s,m)=>s+(m.creditos??0),0)*10000)/10000;
  return {
    total,
    conteos: oficial ? conteos : null,
    porcentaje: oficial && total ? Math.floor(conteos.ACREDITADA * 100 / total) : null,
    creditosPlan: creditosConocidos ? sumar(materias) : null,
    creditosAcreditados: oficial && creditosConocidos ? sumar(materias.filter(m=>m.codigoEstado==='ACREDITADA')) : null,
    conclusionCurricular: oficial && total ? conteos.ACREDITADA===total : null,
  };
}
