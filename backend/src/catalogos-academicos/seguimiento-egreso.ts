import type { EstadoMateriaAlumno } from './resumen-avance-alumno';

const tipos = ['NO_ADEUDO', 'SERVICIO_SOCIAL', 'CONCLUSION'] as const;
type Documento = { tipo: string; createdAt: Date };
export function seguimientoDocumentalEgreso(existe: boolean, documentos: readonly Documento[]) {
  return tipos.map(tipo => {
    const documento = documentos.find(d => d.tipo === tipo);
    return { tipo, estado: !existe ? 'SIN_EXPEDIENTE' : documento ? 'DOCUMENTADO' : 'PENDIENTE',
      fecha: existe && documento ? documento.createdAt.toISOString() : null };
  });
}
type Materia = { tipo: 'OBLIGATORIA' | 'OPTATIVA' | null; codigoEstado: EstadoMateriaAlumno };
export function desgloseOptativas(materias: readonly Materia[], oficial: boolean) {
  const contar = (tipo: Materia['tipo']) => {
    const filas = materias.filter(m => m.tipo === tipo);
    return { total: filas.length, acreditadas: oficial ? filas.filter(m => m.codigoEstado === 'ACREDITADA').length : null };
  };
  return { obligatorias: contar('OBLIGATORIA'), optativas: contar('OPTATIVA'), sinTipo: contar(null).total };
}
