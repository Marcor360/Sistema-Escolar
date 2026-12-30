import { cargaAsignaciones, cargaCarreras, cargaNiveles, cargaPeriodos } from './carga-escolar';
import { cargaCargos, cargaConceptos, cargaPagos } from './carga-finanzas';
import { CargaLote } from './carga-comun';

export const CARGAS_LOTE = {
  NIVELES: cargaNiveles,
  CARRERAS: cargaCarreras,
  PERIODOS: cargaPeriodos,
  ASIGNACIONES: cargaAsignaciones,
  CONCEPTOS: cargaConceptos,
  CARGOS: cargaCargos,
  PAGOS: cargaPagos,
};
export type TipoLote = keyof typeof CARGAS_LOTE;

export const esCargaLote = (tipo: string): tipo is TipoLote => Object.prototype.hasOwnProperty.call(CARGAS_LOTE, tipo);
export const cargaDe = (tipo: TipoLote) => CARGAS_LOTE[tipo] as CargaLote<unknown>;
export const COLUMNAS_LOTE = Object.fromEntries(
  Object.entries(CARGAS_LOTE).map(([tipo, carga]) => [tipo, carga.columnas]),
) as Record<TipoLote, string[]>;
