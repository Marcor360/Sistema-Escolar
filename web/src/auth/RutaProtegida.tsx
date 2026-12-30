import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { SoloConsulta, usePuedeVer } from './SoloConsulta';

/**
 * Restringe un grupo de rutas a ciertos roles (SUPERADMIN siempre pasa). Dirección entra en modo
 * consulta, salvo a las rutas `soloEdicion`. La API valida de nuevo en el servidor.
 */
export function RutaProtegida({ roles, soloEdicion = false }: { roles: string[]; soloEdicion?: boolean }) {
  const { tieneRol } = useAuth();
  const puedeVer = usePuedeVer();
  if (tieneRol(...roles)) return <Outlet />;
  if (soloEdicion || !puedeVer(...roles)) return <Navigate to="/" replace />;
  return (
    <SoloConsulta>
      <p className="texto-ayuda" role="note">Consulta de dirección: puedes revisar la información, sin modificarla.</p>
      <Outlet />
    </SoloConsulta>
  );
}
