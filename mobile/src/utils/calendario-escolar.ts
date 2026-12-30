/** Fecha civil de la sede: evita diferencias de formato de Intl entre Android, iOS y navegador. */
export function diaCalendarioEscolar(valor: string): string {
  const partes = new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(valor));
  const campo = (tipo: "year" | "month" | "day") => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${campo("year")}-${campo("month")}-${campo("day")}`;
}

export function mesInicialCalendario(inicio: string, fin: string, diaActual: string): string {
  const mesActual = diaActual.slice(0, 7);
  const mesInicio = inicio.slice(0, 7);
  const mesFin = fin.slice(0, 7);
  return mesActual >= mesInicio && mesActual <= mesFin ? mesActual : mesInicio;
}

export interface EventoCalendarioAlumno {
  id: number;
  fechaInicio: string;
  fechaFin: string | null;
  imagenNombre: string | null;
}

/** Un rango inclusivo puede abarcar varios días. Las imágenes no son eventos de fecha. */
export function eventosDelDia<T extends EventoCalendarioAlumno>(eventos: T[], fecha: string): T[] {
  return eventos.filter((e) => !e.imagenNombre &&
    diaCalendarioEscolar(e.fechaInicio) <= fecha &&
    diaCalendarioEscolar(e.fechaFin ?? e.fechaInicio) >= fecha);
}

export const hoyEscolar = () => diaCalendarioEscolar(new Date().toISOString());

/** Desde el primer día del mes (AAAA-MM) hasta su último día, sin pasar de hoy. */
export function limitesMes(mes: string, hoy: string): { desde: string; hasta: string } {
  const [anio, numero] = mes.split("-").map(Number);
  const ultimo = `${mes}-${new Date(Date.UTC(anio, numero, 0)).getUTCDate()}`;
  return { desde: `${mes}-01`, hasta: ultimo < hoy ? ultimo : hoy };
}

export function mesContiguo(mes: string, diferencia: number): string {
  const [anio, numero] = mes.split("-").map(Number);
  return new Date(Date.UTC(anio, numero - 1 + diferencia, 1)).toISOString().slice(0, 7);
}

export function nombreMes(mes: string): string {
  const texto = new Date(`${mes}-01T00:00:00Z`).toLocaleDateString("es-MX", { timeZone: "UTC", month: "long", year: "numeric" });
  return texto[0].toUpperCase() + texto.slice(1);
}
