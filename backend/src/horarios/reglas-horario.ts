export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
export const FORMATO_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function aMinutos(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}

export function aHora(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
}

export interface OcupacionClase {
  grupoId: number;
  docenteId: number | null;
  salonId: number | null;
}

/** Recursos que dos sesiones simultáneas no pueden compartir. */
export function recursosEnChoque(nueva: OcupacionClase, existente: OcupacionClase): string[] {
  const recursos: string[] = [];
  if (nueva.grupoId === existente.grupoId) recursos.push('el grupo');
  if (nueva.docenteId !== null && nueva.docenteId === existente.docenteId) recursos.push('el docente');
  if (nueva.salonId !== null && nueva.salonId === existente.salonId) recursos.push('el salón');
  return recursos;
}
