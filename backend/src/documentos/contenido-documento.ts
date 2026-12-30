import type { HistorialEgreso } from '../titulacion/historial-egreso';
import type { DocumentoEmitido, TipoDocumento } from '../entities';

/** `planteles` son los que aportan datos: solo quien los tiene todos a su alcance emite o descarga el documento. */
interface Titular { planteles: number[]; institucion: string; plantel: string; alumno: string; matricula: string; plan: string | null; rvoe: string | null }
export interface FilaKardex { ciclo: string; clave: string; materia: string; creditos: number; intento: number; calificacion: number; escala: number }
export interface ClaseKardex { plantelId: number; fechaInicio: string; especial: boolean }
export interface ContenidoConstancia extends Titular { nivel: string | null; periodo: string | null; grupo: string; ciclo: string; fechaInicio: string; fechaFin: string }
export interface ContenidoKardex extends Titular { filas: FilaKardex[]; materias: number; promedio: number }
export type Contenido = ContenidoConstancia | ContenidoKardex;

export const TITULOS: Record<TipoDocumento, string> = { CONSTANCIA: 'Constancia de estudios', KARDEX: 'Kárdex de calificaciones' };
const PREFIJOS: Record<TipoDocumento, string> = { CONSTANCIA: 'CE', KARDEX: 'KA' };

export const folio = ({ tipo, id }: Pick<DocumentoEmitido, 'tipo' | 'id'>) => `${PREFIJOS[tipo]}-${String(id).padStart(6, '0')}`;

/** Fecha del centro de México, igual en el PDF y en la verificación. */
export const fechaLarga = (fecha: Date | string) => new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: typeof fecha === 'string' ? 'UTC' : 'America/Mexico_City' })
  .format(typeof fecha === 'string' ? new Date(`${fecha.slice(0, 10)}T12:00:00Z`) : fecha);

/**
 * Solo resultados definitivos con evaluación cerrada; nunca parciales ni promedios propuestos.
 * Van en orden académico: una carga histórica puede crear después las clases de un ciclo anterior.
 */
export function filasKardex(materias: HistorialEgreso['materias'], carreraId: number | null, clases: ReadonlyMap<number, ClaseKardex>) {
  const incluidas = materias
    .flatMap((m) => {
      const clase = clases.get(m.claseId);
      return clase && !clase.especial && m.publicada && m.resultado !== null && m.carreraPlanId === carreraId ? [{ ...m, resultado: m.resultado, clase }] : [];
    })
    .sort((a, b) => a.clase.fechaInicio.localeCompare(b.clase.fechaInicio) || a.intento - b.intento || a.claseId - b.claseId);
  const filas = incluidas.map((m): FilaKardex => ({ ciclo: m.ciclo, clave: m.materia, materia: m.nombre, creditos: m.creditos, intento: m.intento, calificacion: m.resultado, escala: m.escala }));
  return { filas, planteles: [...new Set(incluidas.map((m) => m.clase.plantelId))] };
}

/** Promedio simple en base 10 con el último resultado de cada materia, a dos decimales. Espera las filas en orden académico. */
export function resumenKardex(filas: FilaKardex[]): Pick<ContenidoKardex, 'materias' | 'promedio'> {
  const ultimos = new Map(filas.map((f) => [f.clave, (f.calificacion * 10) / f.escala]));
  const suma = [...ultimos.values()].reduce((total, valor) => total + valor, 0);
  return { materias: ultimos.size, promedio: Math.round((suma / ultimos.size) * 100) / 100 };
}

/** Datos que quien recibe el papel puede comparar; no agrega calificaciones por materia ni datos de contacto. */
export function datosVerificacion(tipo: TipoDocumento, contenido: Contenido) {
  const detalle = tipo === 'CONSTANCIA'
    ? { grupo: (contenido as ContenidoConstancia).grupo, ciclo: (contenido as ContenidoConstancia).ciclo }
    : { materias: (contenido as ContenidoKardex).materias, promedio: (contenido as ContenidoKardex).promedio };
  return { titulo: TITULOS[tipo], institucion: contenido.institucion, plantel: contenido.plantel, alumno: contenido.alumno, plan: contenido.plan, ...detalle };
}
