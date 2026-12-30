import type { ReactNode } from 'react';

export interface SesionHorario {
  id: number; grupoMateriaId: number; diaSemana: number; inicio: string; fin: string;
  materia: string; grupo: string; docente: string | null; salonId: number | null; salon: string | null;
}

export const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Semana por día. Sábado y domingo solo aparecen cuando tienen clases. */
export function HorarioSemanal({ sesiones, detalle, acciones }: {
  sesiones: SesionHorario[];
  detalle: (sesion: SesionHorario) => (string | null)[];
  acciones?: (sesion: SesionHorario) => ReactNode;
}) {
  const semana = DIAS_SEMANA
    .map((nombre, indice) => ({ nombre, clases: sesiones.filter((s) => s.diaSemana === indice + 1) }))
    .filter(({ clases }, indice) => indice < 5 || clases.length > 0);
  return (
    <div className="horario-semana">
      {semana.map(({ nombre, clases }) => (
        <section key={nombre} aria-label={nombre}>
          <h3>{nombre}</h3>
          {clases.length === 0 && <p className="texto-ayuda">Sin clases</p>}
          <ul>
            {clases.map((sesion) => (
              <li key={sesion.id}>
                <span className="horario-hora">{sesion.inicio} a {sesion.fin}</span>
                <strong>{sesion.materia}</strong>
                {detalle(sesion).filter(Boolean).map((texto) => <span key={texto}>{texto}</span>)}
                {acciones?.(sesion)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
