import type { crearAdjuntoEnMemoria } from './utils/adjunto-en-memoria';
import { createContext, useContext } from 'react';

export interface Sesion {
  sub: number;
  email: string;
  nombre: string;
  roles: string[];
  passwordChangeRequired?: boolean;
}

export interface SesionContexto {
  sesion: Sesion | null;
  adjuntoEnMemoria?: ReturnType<typeof crearAdjuntoEnMemoria>;
  iniciar: (email: string, password: string) => Promise<void>;
  cerrar: () => Promise<void>;
  finalizarSesionLocal: () => Promise<void>;
}

export const SesionContext = createContext<SesionContexto>(null as unknown as SesionContexto);
export const useSesion = () => useContext(SesionContext);
