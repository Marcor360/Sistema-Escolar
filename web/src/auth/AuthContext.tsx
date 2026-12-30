import { ActivarSegundoFactor } from '../components/ActivarSegundoFactor';
import { CampoPassword } from '../components/CampoPassword';
import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { api, establecerToken, obtenerTokenSesion, renovarSesion, mensajeDeError, registrarSesionExpirada } from '../api/client';
import { CLAVE_ACTIVIDAD, CLAVE_CIERRE, LIMITE_INACTIVIDAD_MS, cierreLocalActivo, guardarUltimaActividad, iniciarActividadAutenticada, inactividadVencida, leerUltimaActividad, registrarCierreLocal } from './inactividad';

export interface Sesion {
  sub: number;
  email: string;
  nombre: string;
  roles: string[];
  passwordChangeRequired?: boolean;
  segundoFactorPendiente?: boolean;
}

type Acceso = { accessToken: string; usuario: Sesion };

interface AuthValue {
  sesion: Sesion | null;
  cargando: boolean;
  errorInicio: boolean;
  /** Devuelve el desafío cuando la cuenta usa verificación en dos pasos. */
  login: (email: string, password: string) => Promise<string | null>;
  verificarSegundoFactor: (desafio: string, codigo: string) => Promise<void>;
  logout: () => Promise<void>;
  finalizarSesionLocal: () => void;
  tieneRol: (...roles: string[]) => boolean;
}

const AuthContext = createContext<AuthValue>(null as unknown as AuthValue);

function dispositivoDelNavegador() {
  try {
    const clave = 'escolar_dispositivo';
    const guardado = localStorage.getItem(clave);
    if (guardado && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(guardado)) return guardado;
    const nuevo = crypto.randomUUID();
    localStorage.setItem(clave, nuevo);
    return nuevo;
  } catch {
    return undefined;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorInicio, setErrorInicio] = useState(false);
  const usuarioSesion = sesion?.sub;
  const revocacion = useRef<Promise<void>>(Promise.resolve());
  const cancelarRevocacion = useRef<AbortController | null>(null);

  useEffect(() => {
    let activo = true;
    localStorage.removeItem('token'); localStorage.removeItem('sesion');
    const ultima = leerUltimaActividad();
    if (cierreLocalActivo() || (ultima !== null && inactividadVencida(ultima, Date.now()))) {
      if (!cierreLocalActivo()) registrarCierreLocal('inactividad');
      setCargando(false);
      return;
    }
    renovarSesion().then(() => api.get<{
      id: number; email: string; nombreCompleto: string; roles: { clave: string }[]; passwordChangeRequired: boolean; segundoFactorPendiente?: boolean;
    }>('/auth/me')).then(({ data }) => {
      if (!activo || cierreLocalActivo()) return;
      const actual: Sesion = {
        sub: data.id, email: data.email, nombre: data.nombreCompleto,
        roles: data.roles.map((rol) => rol.clave), passwordChangeRequired: data.passwordChangeRequired,
        segundoFactorPendiente: data.segundoFactorPendiente,
      };

      setSesion(actual);
    }).catch((error: { response?: { status?: number } }) => {
      if (!activo) return;
      localStorage.removeItem('sesion');
      if (error.response?.status === 401 || error.response?.status === 403) {
        localStorage.removeItem('token');
      } else {
        setErrorInicio(true);
      }
    }).finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, []);

  useEffect(() => { registrarSesionExpirada(() => setSesion(null)); return () => registrarSesionExpirada(null); }, []);

  const abrirSesion = ({ accessToken, usuario }: Acceso) => {
    iniciarActividadAutenticada();
    establecerToken(accessToken);
    setSesion(usuario);
  };

  const login = async (email: string, password: string) => {
    // Un refresh de logout antiguo no debe sobrescribir la cookie del login nuevo.
    cancelarRevocacion.current?.abort();
    await revocacion.current;
    const { data } = await api.post<Acceso | { segundoFactorRequerido: true; desafio: string }>('/auth/login',
      { email, password, dispositivoId: dispositivoDelNavegador() });
    if ('desafio' in data) return data.desafio;
    abrirSesion(data);
    return null;
  };

  const verificarSegundoFactor = async (desafio: string, codigo: string) => {
    const { data } = await api.post<Acceso>('/auth/login/verificacion', { desafio, codigo, dispositivoId: dispositivoDelNavegador() });
    abrirSesion(data);
  };

  const cerrarLocal = (motivo: 'manual' | 'inactividad') => {
    registrarCierreLocal(motivo);
    establecerToken(null);
    setSesion(null);
  };

  const finalizarSesionLocal = () => cerrarLocal('manual');

  // Revocación de mejor esfuerzo: el cierre local no depende de que la red responda.
  const revocarDispositivo = (token: string | null) => {
    if (!token || typeof fetch !== 'function') return;
    // Tras 30 minutos el access (15m) ya expiró: rotar solo para revocar la sesión.
    const control = new AbortController();
    cancelarRevocacion.current?.abort();
    cancelarRevocacion.current = control;
    revocacion.current = (async () => {
      const url = api.defaults.baseURL;
      const sesionDelToken = (acceso: string): string | null => {
        try {
          const cuerpo = acceso.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
          const payload: unknown = JSON.parse(atob(cuerpo));
          return typeof payload === 'object' && payload !== null &&
            'sid' in payload && typeof payload.sid === 'string' ? payload.sid : null;
        } catch { return null; }
      };
      const sidAnterior = sesionDelToken(token);
      const retirar = (acceso: string) => fetch(`${url}/auth/logout`, {
        method: 'POST', credentials: 'include', keepalive: true, signal: control.signal,
        headers: { Authorization: `Bearer ${acceso}`, 'x-portal': 'WEB' },
      });
      const intento = await retirar(token);
      if (intento.status !== 401 || !cierreLocalActivo()) return;
      const nuevo = await fetch(`${url}/auth/refresh`, {
        method: 'POST', credentials: 'include', keepalive: true, signal: control.signal,
        headers: { 'x-portal': 'WEB', 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!nuevo.ok) return;
      const datos: { accessToken?: string } = await nuevo.json();
      // Una autenticación manual nueva no puede ser revocada por un logout tardío.
      if (datos.accessToken && sidAnterior && sesionDelToken(datos.accessToken) === sidAnterior &&
          cierreLocalActivo()) await retirar(datos.accessToken);
    })().catch(() => undefined).finally(() => {
      if (cancelarRevocacion.current === control) cancelarRevocacion.current = null;
    });
  };

  const logout = async () => {
    const token = obtenerTokenSesion();
    finalizarSesionLocal();
    revocarDispositivo(token);
  };

  useEffect(() => {
    if (!usuarioSesion) return;
    let cerrada = false;
    let ultimo = leerUltimaActividad() ?? Date.now();
    let ultimaPersistida = ultimo;
    let ultimoEnvioActividad = 0;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    if (leerUltimaActividad() === null) guardarUltimaActividad(ultimo);

    const vencer = () => {
      if (cerrada) return;
      cerrada = true;
      const token = obtenerTokenSesion();
      cerrarLocal('inactividad');
      revocarDispositivo(token);
    };
    const comprobar = () => {
      if (cerrada) return;
      const compartida = leerUltimaActividad();
      if (compartida !== null && compartida > ultimo) ultimo = compartida;
      if (inactividadVencida(ultimo, Date.now())) { vencer(); return; }
      if (temporizador) clearTimeout(temporizador);
      temporizador = setTimeout(comprobar, LIMITE_INACTIVIDAD_MS - (Date.now() - ultimo));
    };
    const actividad = () => {
      if (cerrada) return;
      const ahora = Date.now();
      if (inactividadVencida(ultimo, ahora)) { comprobar(); return; }
      ultimo = ahora;
      // Solo las interacciones de la persona actualizan la caducidad en la API.
      // El refresh JWT, polling y cargas automáticas no renuevan este plazo.
      if (ahora - ultimoEnvioActividad >= 60_000) {
        ultimoEnvioActividad = ahora;
        void api.post('/auth/actividad').catch(() => undefined);
      }
      if (ahora - ultimaPersistida >= 5000) {
        ultimaPersistida = ahora;
        guardarUltimaActividad(ahora);
      }
    };
    const almacen = (evento: StorageEvent) => {
      if (evento.key === CLAVE_CIERRE && evento.newValue !== null) {
        cerrada = true;
        if (temporizador) clearTimeout(temporizador);
        establecerToken(null);
        setSesion(null);
      } else if (evento.key === CLAVE_ACTIVIDAD && evento.newValue) {
        const fecha = Number(evento.newValue);
        if (Number.isFinite(fecha) && fecha <= Date.now() && fecha > ultimo) ultimo = fecha;
      }
    };
    const reanudar = () => { if (!document.hidden) comprobar(); };
    const eventos = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    for (const nombre of eventos) window.addEventListener(nombre, actividad, { passive: true });
    window.addEventListener('storage', almacen);
    window.addEventListener('focus', comprobar);
    document.addEventListener('visibilitychange', reanudar);
    comprobar();
    return () => {
      cerrada = true;
      if (temporizador) clearTimeout(temporizador);
      for (const nombre of eventos) window.removeEventListener(nombre, actividad);
      window.removeEventListener('storage', almacen);
      window.removeEventListener('focus', comprobar);
      document.removeEventListener('visibilitychange', reanudar);
    };
  }, [usuarioSesion]);

  const tieneRol = (...roles: string[]) =>
    sesion !== null &&
    (sesion.roles.includes('SUPERADMIN') || roles.some((r) => sesion.roles.includes(r)));

  return (
    <AuthContext.Provider value={{ sesion, cargando, errorInicio, login, verificarSegundoFactor, logout, finalizarSesionLocal, tieneRol }}>
      {sesion?.passwordChangeRequired ? <CambiarTemporal alCambiar={finalizarSesionLocal} />
        : sesion?.segundoFactorPendiente ? (
          <ExigirSegundoFactor salir={() => void logout()} alTerminar={() => setSesion({ ...sesion, segundoFactorPendiente: false })} />
        ) : children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

function ExigirSegundoFactor({ alTerminar, salir }: { alTerminar: () => void; salir: () => void }) {
  return <main className="panel pantalla-verificacion"><h1>Activa la verificación en dos pasos</h1>
    <p>Tu rol da acceso a información sensible. Antes de continuar, vincula tu teléfono para proteger la cuenta.</p>
    <ActivarSegundoFactor alTerminar={alTerminar} />
    <button type="button" className="enlace" onClick={salir}>Cerrar sesión</button></main>;
}

function CambiarTemporal({ alCambiar }: { alCambiar: () => void }) {
  const [actual, setActual] = useState(''); const [nueva, setNueva] = useState('');
  const [error, setError] = useState(''); const [enviando, setEnviando] = useState(false);
  return <main className="panel"><h1>Cambia tu contraseña temporal</h1><p>Para proteger tu cuenta, elige una contraseña nueva antes de continuar.</p>
    <form onSubmit={async (e) => { e.preventDefault(); if (enviando) return; setEnviando(true); setError('');
      try { await api.post('/auth/cambiar-password', { actual, nueva }); alCambiar(); }
      catch (err) { setError(mensajeDeError(err)); } finally { setEnviando(false); }
    }}>
      <label htmlFor="temporal">Contraseña temporal</label><CampoPassword id="temporal" required autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} />
      <label htmlFor="nueva">Nueva contraseña</label><CampoPassword id="nueva" required minLength={8} autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} />
      <button disabled={enviando}>Cambiar contraseña y volver a iniciar sesión</button>{error && <p role="alert">{error}</p>}
    </form></main>;
}
