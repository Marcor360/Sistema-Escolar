/** SQL Server admite 2,100 parámetros por consulta: las listas de ids largas se consultan por partes. */
export const MAX_IDS_POR_CONSULTA = 1000;

export function enLotes<T>(datos: readonly T[], tamano = MAX_IDS_POR_CONSULTA): T[][] {
  return Array.from({ length: Math.ceil(datos.length / tamano) }, (_, i) => datos.slice(i * tamano, (i + 1) * tamano));
}
