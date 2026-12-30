import { usePuedeVer } from '../auth/SoloConsulta';
import { rolesDeConsulta } from '../auth/roles';
import { version } from '../../package.json';
import { esFormularioModulo } from '../components/ModuloTrabajo';
import { descripcionSeccion } from './ayudas-seccion';
import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Cargando } from '../components/Cargando';
import { Campana } from '../components/Campana';
import { archivosBase } from '../api/client';
import { useMarca } from '../marca/MarcaContext';
import { IconoTabler, type NombreIcono } from '../components/IconoTabler';
import { RecorridoInicial } from '../components/RecorridoInicial';
import { construirRecorrido, recorridosPorArea } from '../components/recorrido-por-rol';

const secciones: { destino: string; etiqueta: string; roles: string[]; soloEdicion?: boolean }[] = [
  { destino: '/boletas', etiqueta: 'Boletas y revisiones', roles: ['MAESTRO','ADMINISTRATIVO','DIRECTOR'] },
  { destino: '/seguimiento', etiqueta: 'Seguimiento y pendientes', roles: ['ALUMNO','MAESTRO','ADMINISTRATIVO','FINANZAS'] },
  { destino: '/expedientes-egreso', etiqueta: 'Expedientes de egreso', roles: ['DIRECTOR','ADMINISTRATIVO','FINANZAS'] },
  { destino: '/documentos', etiqueta: 'Constancias y kárdex', roles: ['ADMINISTRATIVO'] },
  { destino: '/asistencias', etiqueta: 'Asistencias', roles: ['ALUMNO','MAESTRO','ADMINISTRATIVO'] },
  { destino: '/horarios', etiqueta: 'Horarios', roles: ['ALUMNO','MAESTRO','ADMINISTRATIVO'] },
  { destino: '/biblioteca', etiqueta: 'Biblioteca', roles: ['ADMINISTRATIVO'] },
  { destino: '/operaciones', etiqueta: 'Importar y promover', roles: ['ADMINISTRATIVO'], soloEdicion: true },
  { destino: '/conducta', etiqueta: 'Conducta e incidencias', roles: ['ADMINISTRATIVO', 'MAESTRO'] },
  { destino: '/analitica', etiqueta: 'Analítica', roles: ['ADMINISTRATIVO', 'FINANZAS', 'MAESTRO'] },
  { destino: '/', etiqueta: 'Panel', roles: ['ADMINISTRATIVO', 'FINANZAS', 'MAESTRO'] },
  { destino: '/alumnos', etiqueta: 'Alumnos', roles: ['ADMINISTRATIVO', 'FINANZAS'] },
  { destino: '/planteles', etiqueta: 'Planteles', roles: ['ADMINISTRATIVO', 'FINANZAS'] },
  { destino: '/docentes', etiqueta: 'Docentes', roles: ['ADMINISTRATIVO'] },
  { destino: '/apertura-cartera', etiqueta: 'Apertura de cartera', roles: ['ADMINISTRATIVO'] },
  { destino: '/recursamientos', etiqueta: 'Recursamientos', roles: ['ADMINISTRATIVO'] },
  { destino: '/programas-especiales', etiqueta: 'Programas especiales', roles: ['ADMINISTRATIVO'] },
  { destino: '/catalogos-academicos', etiqueta: 'Catálogos académicos', roles: ['ADMINISTRATIVO'] },
  { destino: '/materias', etiqueta: 'Materias', roles: ['ADMINISTRATIVO'] },
  { destino: '/grupos', etiqueta: 'Grupos', roles: ['ADMINISTRATIVO'] },
  { destino: '/temarios', etiqueta: 'Temarios', roles: ['MAESTRO', 'ADMINISTRATIVO'] },
  { destino: '/maestro', etiqueta: 'Mis clases', roles: ['MAESTRO'] },
  { destino: '/calificaciones', etiqueta: 'Calificaciones', roles: ['MAESTRO', 'ADMINISTRATIVO'] },
  { destino: '/calendario', etiqueta: 'Calendario', roles: ['ALUMNO','MAESTRO', 'ADMINISTRATIVO','FINANZAS'] },
  { destino: '/avisos', etiqueta: 'Avisos', roles: ['ADMINISTRATIVO'], soloEdicion: true },
  { destino: '/finanzas', etiqueta: 'Finanzas', roles: ['FINANZAS'] },
  { destino: '/usuarios', etiqueta: 'Usuarios', roles: ['ADMINISTRATIVO', 'FINANZAS', 'MAESTRO'] },
  { destino: '/roles-personal', etiqueta: 'Asignar funciones', roles: ['ADMINISTRATIVO', 'DIRECTOR'] },
  { destino: '/configuracion', etiqueta: 'Configuración', roles: ['SUPERADMIN'] },
];

const gruposMenu = [
  { titulo: 'Inicio y seguimiento', rutas: ['/', '/boletas', '/seguimiento', '/asistencias', '/horarios', '/calendario', '/avisos'] },
  { titulo: 'Control escolar', rutas: ['/alumnos','/documentos', '/expedientes-egreso', '/docentes', '/catalogos-academicos', '/apertura-cartera', '/recursamientos', '/programas-especiales', '/materias', '/grupos', '/operaciones'] },
  { titulo: 'Docencia', rutas: ['/maestro', '/temarios', '/calificaciones', '/conducta'] },
  { titulo: 'Finanzas e informes', rutas: ['/finanzas', '/analitica'] },
  { titulo: 'Administración', rutas: ['/planteles', '/biblioteca', '/usuarios', '/roles-personal', '/configuracion'] },
];

const iconosPorRuta: Record<string, NombreIcono> = {
  '/documentos': 'clipboard-check',
  '/expedientes-egreso': 'clipboard-check',
  '/boletas': 'clipboard-check',
  '/seguimiento': 'clipboard-check',
  '/asistencias': 'clipboard-check',
  '/horarios': 'calendar',
  '/': 'layout-dashboard',
  '/biblioteca': 'book',
  '/operaciones': 'clipboard-check',
  '/conducta': 'clipboard-check',
  '/analitica': 'chart-bar',
  '/alumnos': 'users',
  '/planteles': 'building',
  '/docentes': 'school',
  '/materias': 'book',
  '/catalogos-academicos': 'book',
  '/apertura-cartera': 'coins',
  '/recursamientos': 'clipboard-check',
  '/programas-especiales': 'school',
  '/grupos': 'users',
  '/maestro': 'school',
  '/temarios': 'book',
  '/calificaciones': 'clipboard-check',
  '/calendario': 'calendar',
  '/avisos': 'bell',
  '/finanzas': 'coins',
  '/usuarios': 'users',
  '/roles-personal': 'users',
  '/configuracion': 'settings',
};

export function Shell() {
  const { sesion, logout, tieneRol } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { marca } = useMarca();
  useEffect(() => { document.title = sesion?.roles.includes('ALUMNO') ? marca.nombrePortalAlumno || 'Sistema Escolar Portal Alumno' : marca.nombreAdministrativo || 'Sistema Escolar Administrativo'; }, [sesion?.roles, marca.nombreAdministrativo, marca.nombrePortalAlumno]);
  const puedeVer = usePuedeVer();
  const visibles = secciones.filter(({ roles, soloEdicion }) => (soloEdicion ? tieneRol(...roles) : puedeVer(...roles)));
  const pasosRecorrido = construirRecorrido(gruposMenu, visibles, rolesDeConsulta(sesion?.roles ?? []));
  const [errorCierre, setErrorCierre] = useState('');
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [buscarModulo, setBuscarModulo] = useState('');
  const normalizar = (valor: string) => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const terminoModulo = normalizar(buscarModulo);
  const gruposVisibles = gruposMenu.map(grupo => ({
    ...grupo,
    opciones: visibles.filter(seccion => grupo.rutas.includes(seccion.destino))
      .sort((a, b) => grupo.rutas.indexOf(a.destino) - grupo.rutas.indexOf(b.destino))
      .filter(seccion => seccion.destino !== '/expedientes-egreso' || seccion.roles.some(r => sesion?.roles.includes(r)))
      .filter(seccion => normalizar(seccion.etiqueta + ' ' + grupo.titulo).includes(terminoModulo)),
  })).filter(grupo => grupo.opciones.length > 0);
  const [sinConexion, setSinConexion] = useState(() => navigator.onLine === false);
  const [logoFallo, setLogoFallo] = useState(false);
  const botonMenu = useRef<HTMLButtonElement>(null);
  const botonCerrarMenu = useRef<HTMLButtonElement>(null);
  const lateral = useRef<HTMLElement>(null);
  const contenido = useRef<HTMLElement>(null);
  const saltoContenido = useRef<HTMLAnchorElement>(null);
  const enfocarContenido = useRef(false);
  const menuAnterior = useRef(false);

  useEffect(() => {
    const actualizar = () => setSinConexion(navigator.onLine === false);
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => {
      window.removeEventListener('online', actualizar);
      window.removeEventListener('offline', actualizar);
    };
  }, []);

  const navegarDesdeMenu = () => {
    setBuscarModulo('');
    if (!menuAbierto) return;
    enfocarContenido.current = true;
    setMenuAbierto(false);
  };

  useEffect(() => {
    if (contenido.current) contenido.current.inert = menuAbierto;
    if (saltoContenido.current) saltoContenido.current.inert = menuAbierto;
    if (!menuAbierto && enfocarContenido.current) {
      enfocarContenido.current = false;
      contenido.current?.focus();
    } else if (!menuAbierto && menuAnterior.current) {
      if (window.matchMedia('(max-width: 800px)').matches) botonMenu.current?.focus();
      else lateral.current?.querySelector<HTMLElement>('a.active, a[href]')?.focus();
    }
    menuAnterior.current = menuAbierto;
  }, [menuAbierto]);

  useEffect(() => {
    setMenuAbierto(false);
    setBuscarModulo('');
  }, [location.pathname]);
  useEffect(() => {
    if (!menuAbierto) return;
    const consulta = window.matchMedia('(max-width: 800px)');
    if (!consulta.matches) return;
    const desplazamientoAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const cerrarEnEscritorio = () => {
      if (!consulta.matches) setMenuAbierto(false);
    };
    consulta.addEventListener('change', cerrarEnEscritorio);
    return () => {
      document.body.style.overflow = desplazamientoAnterior;
      consulta.removeEventListener('change', cerrarEnEscritorio);
    };
  }, [menuAbierto]);
  useEffect(() => {
    setLogoFallo(false);
  }, [marca.logoUrl]);
  useEffect(() => {
    if (!menuAbierto) return;
    botonCerrarMenu.current?.focus();
    const manejarTeclado = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        setMenuAbierto(false);
        return;
      }
      if (evento.key !== 'Tab' || !window.matchMedia('(max-width: 800px)').matches) return;
      const elementos = Array.from(
        lateral.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])') ?? [],
      );
      if (!elementos.length) return;
      const primero = elementos[0];
      const ultimo = elementos[elementos.length - 1];
      if (evento.shiftKey && document.activeElement === primero) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primero.focus();
      }
    };
    window.addEventListener('keydown', manejarTeclado);
    return () => window.removeEventListener('keydown', manejarTeclado);
  }, [menuAbierto]);

  // Alta y edición tienen el mismo control de sesión/rol y un área sin navegación lateral.
  if (location.pathname === '/recursamientos/nuevo' || location.pathname === '/apertura-cartera/nueva' || /^\/programas-especiales\/(nuevo|\d+\/grupos\/nuevo)\/?$/.test(location.pathname) || /^\/docentes\/(nuevo|\d+\/editar)\/?$/.test(location.pathname) || /^\/catalogos-academicos\/(niveles|carreras|periodos)\/(nuevo|\d+)\/?$/.test(location.pathname)) {
    return <><a className="skip-link" href="#contenido-principal">Saltar al formulario</a><div id="contenido-principal" tabIndex={-1}><Suspense fallback={<Cargando />}><Outlet /></Suspense></div></>;
  }

  return (
    <div data-portal-sistema={sesion?.roles.includes('ALUMNO') ? 'ALUMNO' : 'ADMINISTRATIVO'} className={`shell${esFormularioModulo(new URLSearchParams(location.search).get('vista') || '') ? ' shell-enfoque' : ''}`}>
      <a ref={saltoContenido} className="skip-link" href="#contenido-principal">
        Saltar al contenido principal
      </a>
      {menuAbierto && (
        <button
          type="button"
          tabIndex={-1}
          className="menu-fondo"
          aria-label="Cerrar navegación"
          onClick={() => {
            setMenuAbierto(false);
          }}
        />
      )}
      <aside
        ref={lateral}
        className={`lateral${menuAbierto ? ' lateral-abierto' : ''}${marca.tamanoLogo === 'GRANDE' ? ' logo-amplio' : ''}`}
        role={menuAbierto ? 'dialog' : undefined}
        aria-modal={menuAbierto ? true : undefined}
        aria-label="Menú principal"
      >
        <button ref={botonCerrarMenu} type="button" className="menu-cerrar" onClick={() => setMenuAbierto(false)}>
          <span>Cerrar menú</span> <IconoTabler nombre="x" />
        </button>
        {marca.logoUrl && !logoFallo ? (
          <img
            className="logo-marca"
            src={archivosBase + marca.logoUrl}
            alt={marca.nombreInstitucion}
            onError={() => setLogoFallo(true)}
          />
        ) : (
          <div className="monograma" aria-hidden>
            {marca.nombreCorto}
          </div>
        )}
        <p className="lateral-titulo" title={marca.nombreInstitucion}>
          {sesion?.roles.includes('ALUMNO') ? marca.nombrePortalAlumno || 'Sistema Escolar Portal Alumno' : marca.nombreAdministrativo || 'Sistema Escolar Administrativo'}
        </p>
        <div className="menu-panel">
          <div className="busqueda-modulos">
            <label htmlFor="busqueda-modulos">Buscar módulo</label>
            <input id="busqueda-modulos" type="search" placeholder="Ej. Alumnos" value={buscarModulo}
              onChange={evento => setBuscarModulo(evento.target.value)} aria-controls="navegacion-escolar" />
            {terminoModulo && <p role="status">{gruposVisibles.reduce((total, grupo) => total + grupo.opciones.length, 0)} módulos encontrados</p>}
            {buscarModulo && <button type="button" className="boton fantasma" onClick={() => setBuscarModulo('')}>Limpiar búsqueda</button>}
          </div>
          <nav id="navegacion-escolar" aria-label="Navegación principal">
            {gruposVisibles.map((grupo) => {
              return (
                <div className="menu-grupo" key={grupo.titulo} role="group" aria-label={grupo.titulo}>
                  <p className="menu-grupo-titulo">{grupo.titulo}</p>
                  {grupo.opciones.map((s) => (
                    <NavLink key={s.destino} to={s.destino} end={s.destino === '/'} onClick={navegarDesdeMenu}>
                      <IconoTabler nombre={iconosPorRuta[s.destino]} />
                      <span>{s.etiqueta}</span>
                    </NavLink>
                  ))}
                </div>
              );
            })}
          </nav>
          <div className="lateral-pie">
            <p>{sesion?.nombre}</p>
            <NavLink to="/cuenta" className="pie-enlace" onClick={navegarDesdeMenu}>
              Mi cuenta
            </NavLink>
            <p className="rol">{sesion?.roles.join(' · ')}</p>
            <p className="detalle">Versión del sistema: {version}</p>
            <button type="button" className="boton fantasma" onClick={() => { setMenuAbierto(false); window.dispatchEvent(new Event('escolar:reiniciar-recorrido')); }}>Ver recorrido</button>
            <p className="detalle">Por seguridad, el sistema cierra la sesión tras 30 minutos sin actividad.</p>
            {errorCierre && (
              <p className="mensaje-error" role="alert">
                {errorCierre}
              </p>
            )}
            <button
              className="boton fantasma"
              onClick={async () => {
                setErrorCierre('');
                try {
                  await logout();
                  navigate('/login');
                } catch {
                  setErrorCierre('No se pudo cerrar la sesión en el servidor. Inténtalo de nuevo.');
                }
              }}
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </aside>
      <main ref={contenido} className="contenido" id="contenido-principal" tabIndex={-1}>
        <div className="barra-superior">
          <span className="barra-contexto">
            Espacio de trabajo <strong>{sesion?.roles.join(' · ')}</strong>
          </span>
          <Campana key={sesion?.sub} />
          <button
            ref={botonMenu}
            type="button"
            className="menu-movil"
            aria-label="Abrir menú"
            aria-expanded={menuAbierto}
            aria-controls="navegacion-escolar"
            onClick={() => setMenuAbierto((abierto) => !abierto)}
          >
            <IconoTabler nombre="menu-2" /> <span>Menú</span>
          </button>
        </div>
        {sinConexion && (
          <p className="mensaje-error" role="alert">
            Tu dispositivo está sin conexión. Los datos visibles pueden estar desactualizados. Conéctate y vuelve a
            cargar la sección antes de guardar cambios.
          </p>
        )}
        <GuiaSeccion ruta={location.pathname} />
        <Suspense fallback={<Cargando />}>
          <Outlet />
        </Suspense>
      </main>
      <RecorridoInicial areas={recorridosPorArea(visibles,sesion?.roles??[])} usuarioId={sesion?.sub} roles={sesion?.roles ?? []} pasos={pasosRecorrido} />
    </div>
  );
}

function GuiaSeccion({ ruta }: { ruta: string }) {
  const descripcion = descripcionSeccion(ruta);
  if (!descripcion) return null;
  return (
    <details className="panel" style={{ padding: 12, marginBottom: 16 }}>
      <summary style={{ cursor: 'pointer', minHeight: 44 }}>¿Para qué sirve esta sección?</summary>
      <p>{descripcion}</p>
      <p>Las opciones dependen de tus permisos. No compartas tu contraseña y cierra sesión en equipos compartidos.</p>
    </details>
  );
}
