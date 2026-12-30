import { diaCalendarioEscolar } from "./calendario-escolar";

/** Las fechas escolares se muestran en la zona de operación, no la zona del teléfono. */
export function fechaHoraEscolar(valor: string | number): string {
  return new Date(valor).toLocaleString("es-MX", {
    timeZone: "America/Mexico_City",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Fecha sin hora (AAAA-MM-DD). No pasa por la zona horaria para no cambiar de día. */
export function fechaEscolar(valor: string): string {
  const [anio, mes, dia] = valor.slice(0, 10).split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleDateString("es-MX", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
}

/** Plazo de una tarea respecto a hoy. */
export function plazoEntrega(fecha: string | null, ahora = Date.now()): { texto: string; vencido: boolean } {
  if (!fecha) return { texto: "Sin fecha límite", vencido: false };
  if (Date.parse(fecha) < ahora) return { texto: `Venció: ${fechaHoraEscolar(fecha)}`, vencido: true };
  const dias = (Date.parse(diaCalendarioEscolar(fecha)) - Date.parse(diaCalendarioEscolar(new Date(ahora).toISOString()))) / 86_400_000;
  const hora = new Date(fecha).toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit" });
  if (dias === 0) return { texto: `Vence hoy, ${hora}`, vencido: false };
  if (dias === 1) return { texto: `Vence mañana, ${hora}`, vencido: false };
  return { texto: `Vence: ${fechaHoraEscolar(fecha)}`, vencido: false };
}
