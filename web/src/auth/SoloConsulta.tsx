import { createContext, ReactNode, useContext } from 'react';
import { useAuth } from './AuthContext';
import { rolesDeConsulta } from './roles';

const ConsultaContext = createContext(false);

/** Marca su contenido como solo lectura; la API rechaza de nuevo cualquier escritura. */
export function SoloConsulta({ activa = true, children }: { activa?: boolean; children: ReactNode }) {
  return <ConsultaContext.Provider value={activa}>{children}</ConsultaContext.Provider>;
}

export const useSoloConsulta = () => useContext(ConsultaContext);

/** Acciones que modifican datos: no se muestran en una consulta de solo lectura. */
export function SoloEdicion({ children }: { children: ReactNode }) {
  return useSoloConsulta() ? null : children;
}

export function usePuedeVer() {
  const visibles = rolesDeConsulta(useAuth().sesion?.roles ?? []);
  return (...roles: string[]) => ['SUPERADMIN', ...roles].some((rol) => visibles.includes(rol));
}
