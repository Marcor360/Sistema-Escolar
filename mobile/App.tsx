import { AlertasWeb } from "./src/components/AlertasWeb";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { RecorridoAlumno } from './src/components/RecorridoAlumno';
import {
  configurarCacheAcademica,
  limpiarCacheAcademica,
} from "./src/api/cache-academica";
import * as Notifications from "expo-notifications";
import { activarPush, limpiarPreferenciaPushLocal } from "./src/push";
import { preferenciaBiometrica, desbloquearBiometria } from "./src/biometria";
import { CLAVE_ULTIMA_ACTIVIDAD, crearControlInactividad, crearPersistenciaActividad, actividadRestaurable } from "./src/utils/inactividad";
import { debeNotificarActividad } from "./src/utils/pulso-actividad";
import { CabeceraAlumno, NavegacionAlumno } from './src/components/PortalAlumno';
import { AnchoPortalContext, IdentidadAlumnoContext } from './src/portal-alumno';
import { CalendarioAlumnoScreen, TramitesAlumnoScreen } from './src/screens/ServiciosAlumno';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, AppState, BackHandler, Platform, TouchableOpacity, View, useColorScheme, useWindowDimensions } from "react-native";
import { Text, FuenteContext } from "./src/components/Texto";
import { useFonts } from "expo-font";
import * as SecureStore from "./src/almacen-seguro";
import {
  api,
  archivosBase,
  mensajeDeError,
  registrarSesionExpirada,
  TOKEN_KEY,
  REFRESH_KEY,
  establecerTokensSesion,
  eliminarTokensSesion,
} from "./src/api/client";
import { ErrorVisible } from "./src/api/errores";
import { Sesion, SesionContext } from "./src/sesion";
import { crearAdjuntoEnMemoria } from "./src/utils/adjunto-en-memoria";
import { colores as coloresIniciales, textoSobreFondo } from "./src/theme";
import { paletaAlumno, TemaAlumnoContext, useTemaAlumno, type ModoAlumno } from "./src/tema-alumno";
import { guardarPreferencia, leerPreferencia } from "./src/utils/preferencias-web";
import { guardarRutaAlumno, leerRutaAlumno } from "./src/utils/ruta-alumno";
import { enlacesPortalAlumno, type PortalAlumnoParamList, type PerfilAlumnoParamList, type MateriasAlumnoParamList } from "./src/utils/enlaces-portal-alumno";
import { obtenerDispositivoId } from "./src/api/dispositivo";
import CambioPasswordInicial from "./src/screens/CambioPasswordInicial";
import LoginScreen from "./src/screens/Login";
import InicioScreen from "./src/screens/Inicio";
import ConsentimientoInstitucional, { EstadoConsentimiento } from "./src/screens/ConsentimientoInstitucional";
import TareasScreen from "./src/screens/Tareas";
import MateriasScreen from "./src/screens/Materias";
import CalificacionesScreen from "./src/screens/Calificaciones";
import EstadoCuentaScreen from "./src/screens/EstadoCuenta";
import PerfilScreen from "./src/screens/Perfil";
import DocumentosScreen from "./src/screens/Documentos";
import { AvancePlan } from "./src/components/AvancePlan";
import { cargarMarca, esMarcaValida, mismaMarca } from "./src/marca-carga";
import {
  MARCA_CACHE_KEY,
  MARCA_POR_DEFECTO,
  Marca,
  MarcaContext,
} from "./src/marca";

const navegacion = createNavigationContainerRef<PortalAlumnoParamList>();
const Tab = createBottomTabNavigator();
const PerfilStack = createNativeStackNavigator<PerfilAlumnoParamList>();

function PerfilConDocumentos() {
  const { colores } = useTemaAlumno();
  return (
    <PerfilStack.Navigator screenOptions={{
      headerStyle: { backgroundColor: colores.superficie },
      headerTintColor: colores.tinta,
    }}>
      <PerfilStack.Screen name="MiPerfil" options={{ title: "Perfil", headerShown: false }}>
        {({ navigation }) => <PerfilScreen abrirDocumentos={() => navigation.navigate("MisDocumentos")} abrirCarrera={() => navigation.navigate("MiCarrera")} />}
      </PerfilStack.Screen>
      <PerfilStack.Screen name="MisDocumentos" component={DocumentosScreen} options={{ title: "Mis documentos" }} />
      <PerfilStack.Screen name="MiCarrera" options={{ title: "Mi carrera" }}>
        {({ navigation }) => <AvancePlan abrirDocumentos={() => navigation.navigate("MisDocumentos")} abrirHistorial={() => { if (navegacion.isReady()) navegacion.navigate("Calificaciones"); }} />}
      </PerfilStack.Screen>
    </PerfilStack.Navigator>
  );
}

const MateriasStack = createNativeStackNavigator<MateriasAlumnoParamList>();
function MateriasConTareas() {
  const { colores } = useTemaAlumno();
  return <MateriasStack.Navigator screenOptions={{ headerStyle: { backgroundColor: colores.superficie }, headerTintColor: colores.tinta }}>
    <MateriasStack.Screen name="MisMaterias" options={{ title: "Materias", headerShown: false }}>
      {({ navigation }) => <MateriasScreen abrirTareas={() => navigation.navigate("MisTareas")} />}
    </MateriasStack.Screen>
    <MateriasStack.Screen name="MisTareas" component={TareasScreen} options={{ title: "Tareas y entregas" }} />
  </MateriasStack.Navigator>;
}

function AppInterna({ marca, setMarca }: { marca: Marca; setMarca: (marca: Marca) => void }) {
  const { colores, oscuro } = useTemaAlumno();
  const { width, fontScale } = useWindowDimensions();
  const escritorio = width >= 1000 && fontScale <= 1.3;
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [identidadAlumno, setIdentidadAlumno] = useState<{ usuarioId: number; matricula: string; estatus: string } | null>(null);
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const usuarioRuta = sesion?.sub;
  const [rutaInicial, setRutaInicial] = useState<{
    usuario: number;
    estado: Awaited<ReturnType<typeof leerRutaAlumno>>;
  }>();
  useEffect(() => {
    let vigente = true;
    setRutaInicial(undefined);
    if (usuarioRuta && Platform.OS === "web") {
      setRutaInicial({ usuario: usuarioRuta, estado: undefined });
    } else if (usuarioRuta)
      void leerRutaAlumno(usuarioRuta)
        .catch(() => undefined)
        .then((estado) => {
          if (vigente) setRutaInicial({ usuario: usuarioRuta, estado });
        });
    return () => {
      vigente = false;
    };
  }, [usuarioRuta]);

  useEffect(() => {
    let vigente = true;
    setIdentidadAlumno(null);
    setMenuAbierto(false);
    if (sesion?.sub) void api.get<{ matricula: string; estatus: string }>('/alumnos/me/perfil').then(({ data }) => {
      if (vigente) setIdentidadAlumno({ usuarioId: sesion.sub, matricula: data.matricula, estatus: data.estatus });
    }).catch(() => { /* Los detalles del perfil se pueden reintentar desde Mi perfil. */ });
    return () => { vigente = false; };
  }, [sesion?.sub]);
  const [adjuntoEnMemoria] = useState(crearAdjuntoEnMemoria);
  const [bloqueoBiometrico, setBloqueoBiometrico] = useState(false);
  const [consultandoBloqueo, setConsultandoBloqueo] = useState(false);
  const usuarioEnDesbloqueo = useRef<number | null>(null);
  const revisionSesion = useRef(0);
  const revocacion = useRef<Promise<void>>(Promise.resolve());
  const [consentimiento, setConsentimiento] = useState<EstadoConsentimiento | null>(null);
  const [errorConsentimiento, setErrorConsentimiento] = useState("");
  const consultaConsentimiento = useRef<Promise<void> | null>(null);
  const consultarConsentimiento = useCallback(() => {
    if (consultaConsentimiento.current) return consultaConsentimiento.current;
    const revision = revisionSesion.current;
    setErrorConsentimiento("");
    const consulta = api.get<EstadoConsentimiento>("/auth/consentimiento")
      .then(({ data }) => {
        if (revision === revisionSesion.current) setConsentimiento(data);
      })
      .catch((error) => {
        if (revision === revisionSesion.current) setErrorConsentimiento(mensajeDeError(error));
      })
      .finally(() => {
        if (consultaConsentimiento.current === consulta) consultaConsentimiento.current = null;
      });
    consultaConsentimiento.current = consulta;
    return consulta;
  }, []);
  const [avisoCierre, setAvisoCierre] = useState("");
  const ultimaActividadGuardada = useRef(Date.now());
  const ultimaActividadPersistida = useRef(0);
  const ultimoAvisoServidor = useRef(0);
  const persistenciaActividad = useRef(crearPersistenciaActividad(
    async (fecha) => {
      if (Platform.OS === "web") guardarPreferencia(CLAVE_ULTIMA_ACTIVIDAD, String(fecha), true);
      else await SecureStore.setItemAsync(CLAVE_ULTIMA_ACTIVIDAD, String(fecha));
    },
    async () => {
      if (Platform.OS === "web") guardarPreferencia(CLAVE_ULTIMA_ACTIVIDAD, null, true);
      else await SecureStore.deleteItemAsync(CLAVE_ULTIMA_ACTIVIDAD);
    },
  ));
  const controlInactividad = useRef<ReturnType<typeof crearControlInactividad> | null>(null);
  const guardarActividad = (fecha: number) => { void persistenciaActividad.current.guardar(fecha); };
  useEffect(() => {
    if (sesion?.sub && !sesion.passwordChangeRequired) void consultarConsentimiento();
    else setConsentimiento(null);
  }, [sesion?.sub, sesion?.passwordChangeRequired, consultarConsentimiento]);
  useEffect(() => {
    configurarCacheAcademica(sesion?.sub ?? null);
    return () => limpiarCacheAcademica();
  }, [sesion?.sub]);
  const [listo, setListo] = useState(false);
  const marcaActual = useRef<Marca>(MARCA_POR_DEFECTO);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    document.title = marca.nombrePortalAlumno || "Sistema Escolar Portal Alumno";
    const enlaceActual = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (marca.faviconAlumnoUrl) {
      let icono = enlaceActual;
      if (!icono) {
        icono = document.createElement('link');
        icono.rel = 'icon';
        icono.dataset.escolarFaviconAgregado = 'true';
        document.head.appendChild(icono);
      } else if (icono.dataset.escolarFaviconOriginal === undefined) {
        icono.dataset.escolarFaviconOriginal = icono.getAttribute('href') ?? '';
      }
      icono.href = archivosBase + marca.faviconAlumnoUrl;
    } else if (enlaceActual?.dataset.escolarFaviconAgregado === 'true') {
      enlaceActual.remove();
    } else if (enlaceActual?.dataset.escolarFaviconOriginal !== undefined) {
      enlaceActual.setAttribute('href', enlaceActual.dataset.escolarFaviconOriginal);
      delete enlaceActual.dataset.escolarFaviconOriginal;
    }
  }, [marca.nombrePortalAlumno, marca.faviconAlumnoUrl]);
  const consultaMarca = useRef<Promise<void> | null>(null);
  const [marcaLista, setMarcaLista] = useState(false);
  const [errorInicio, setErrorInicio] = useState("");

  const aplicarMarcaActual = useCallback((nueva: Marca) => {
    if (mismaMarca(marcaActual.current, nueva)) return;
    marcaActual.current = nueva;
    setMarca(nueva);
  }, [setMarca]);

  const revalidarMarca = useCallback((): Promise<void> => {
    if (consultaMarca.current) return consultaMarca.current;
    const consulta = (async () => {
      try {
        const { data } = await api.get<Marca>("/configuracion/marca");
        if (!esMarcaValida(data)) return;
        if (mismaMarca(marcaActual.current, data)) return;
        aplicarMarcaActual(data);
        if (Platform.OS === "web") guardarPreferencia(MARCA_CACHE_KEY, JSON.stringify(data));
        else await SecureStore.setItemAsync(MARCA_CACHE_KEY, JSON.stringify(data)).catch(() => undefined);
      } catch {
        /* Sin red: mostrar la última marca válida desde el dispositivo. */
      }
    })().finally(() => { if (consultaMarca.current === consulta) consultaMarca.current = null; });
    consultaMarca.current = consulta;
    return consulta;
  }, [aplicarMarcaActual]);

  useEffect(() => {
    const activar = () => {
      if (AppState.currentState === "active") void revalidarMarca();
    };
    const suscripcion = AppState.addEventListener("change", (estado) => {
      if (estado === "active") void revalidarMarca();
    });
    const intervalo = setInterval(activar, 60_000);
    return () => { suscripcion.remove(); clearInterval(intervalo); };
  }, [revalidarMarca]);

  const tema = useMemo(() => {
    const base = oscuro ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colores.enlace,
        background: colores.papel,
        card: colores.superficie,
        text: colores.tinta,
        border: colores.linea,
      },
    };
  }, [colores, oscuro]);

  const restaurarSesion = useCallback(async () => {
    const revision = ++revisionSesion.current;
    setListo(false);
    setErrorInicio("");
    try {
      const token = await SecureStore.getItemAsync(TOKEN_KEY);
      if (revision !== revisionSesion.current) return;
      const actividadWeb = Platform.OS === "web" ? leerPreferencia(CLAVE_ULTIMA_ACTIVIDAD, true) : null;
      if (token || actividadWeb) {
        const usuarioBiometrico = Platform.OS === "web" ? null : await preferenciaBiometrica();
        if (revision !== revisionSesion.current) return;
        usuarioEnDesbloqueo.current = usuarioBiometrico;
        const guardada = Platform.OS === "web" ? actividadWeb : await SecureStore.getItemAsync(CLAVE_ULTIMA_ACTIVIDAD).catch(() => null);
        if (revision !== revisionSesion.current) return;
        const ultima = actividadRestaurable(guardada, Date.now(), usuarioBiometrico !== null);
        if (ultima === null) {
          adjuntoEnMemoria.borrar();
          configurarCacheAcademica(null);
          if (usuarioBiometrico !== null) await limpiarPreferenciaPushLocal(usuarioBiometrico).catch(() => undefined);
          await eliminarTokensSesion();
          await persistenciaActividad.current.borrar();
          usuarioEnDesbloqueo.current = null;
          setBloqueoBiometrico(false);
          setAvisoCierre("La sesión se cerró tras 30 minutos sin actividad. Ingresa nuevamente.");
          return;
        }
        if (usuarioBiometrico !== null) {
          const desbloqueado = await desbloquearBiometria(usuarioBiometrico);
          if (revision !== revisionSesion.current) return;
          if (!desbloqueado) {
            setBloqueoBiometrico(true);
            return;
          }
          setBloqueoBiometrico(false);
        }
        ultimaActividadGuardada.current = ultima;
        ultimaActividadPersistida.current = ultima;
        try {
          const { data } = await api.get("/auth/me");
          if (revision !== revisionSesion.current) return;
          if (usuarioBiometrico === null || data.id !== usuarioBiometrico || data.passwordChangeRequired) adjuntoEnMemoria.borrar();
          if (usuarioBiometrico !== null && data.id !== usuarioBiometrico) {
            await eliminarTokensSesion();
            setAvisoCierre("La cuenta cambió. Ingresa nuevamente para verificar tu identidad.");
            return;
          }
          const roles = data.roles.map((r: { clave: string }) => r.clave);
          if (!roles.includes("ALUMNO")) {
            adjuntoEnMemoria.borrar();
            await eliminarTokensSesion();
            await persistenciaActividad.current.borrar();
            usuarioEnDesbloqueo.current = null;
            setBloqueoBiometrico(false);
            setAvisoCierre("Esta aplicación es exclusiva para alumnos. Usa el portal administrativo.");
            return;
          }
          if (guardada !== String(ultima)) guardarActividad(ultima);
          adjuntoEnMemoria.alDesbloquear(data.id);
          setSesion({
            sub: data.id,
            email: data.email,
            nombre: data.nombreCompleto,
            roles,
            passwordChangeRequired: data.passwordChangeRequired,
          });
        } catch (error) {
          if (revision !== revisionSesion.current) return;
          if ((error as { response?: { status?: number } }).response?.status === 401) adjuntoEnMemoria.borrar();
          if (
            (error as { response?: { status?: number } }).response?.status !==
            401
          ) {
            setErrorInicio(mensajeDeError(error));
          }
        }
      } else {
        adjuntoEnMemoria.borrar();
        usuarioEnDesbloqueo.current = null;
        setBloqueoBiometrico(false);
      }
    } catch (error) {
      if (revision !== revisionSesion.current) return;
      setErrorInicio(mensajeDeError(error));
    } finally {
      if (revision === revisionSesion.current) setListo(true);
    }
  }, []);

  useEffect(() => {
    void restaurarSesion();
  }, [restaurarSesion]);

  useEffect(() => {
    let activa = true;
    void cargarMarca(
      {
        leer: async () => Platform.OS === "web" ? leerPreferencia(MARCA_CACHE_KEY) : SecureStore.getItemAsync(MARCA_CACHE_KEY),
        eliminar: async () => Platform.OS === "web" ? guardarPreferencia(MARCA_CACHE_KEY, null) : SecureStore.deleteItemAsync(MARCA_CACHE_KEY),
        guardar: async (valor) => Platform.OS === "web" ? guardarPreferencia(MARCA_CACHE_KEY, valor) : SecureStore.setItemAsync(MARCA_CACHE_KEY, valor),
        consultar: async () =>
          (await api.get<Marca>("/configuracion/marca")).data,
      },
      MARCA_POR_DEFECTO,
      (valor) => {
        if (activa) {
          aplicarMarcaActual(valor);
          setMarcaLista(true);
        }
      },
    )
      .then((valor) => {
        if (activa) aplicarMarcaActual(valor);
      })
      .finally(() => {
        if (activa) setMarcaLista(true);
      });
    return () => {
      activa = false;
    };
  }, [aplicarMarcaActual]);

  useEffect(() => {
    registrarSesionExpirada(() => {
      adjuntoEnMemoria.borrar();
      revisionSesion.current++;
      setListo(true);
      configurarCacheAcademica(null);
      if (sesion?.sub) void limpiarPreferenciaPushLocal(sesion.sub).catch(() => undefined);
      void persistenciaActividad.current.borrar().catch(() => undefined);
      if (Platform.OS !== "web") void Notifications.dismissAllNotificationsAsync().catch(() => undefined);
      setBloqueoBiometrico(false);
      consultaConsentimiento.current = null;
      setConsentimiento(null);
      setAvisoCierre("Tu sesión terminó. Inicia sesión para continuar.");
      setMenuAbierto(false);
      setSesion(null);
    });
    return () => registrarSesionExpirada(null);
  }, [sesion?.sub]);

  useEffect(() => {
    if (sesion && !sesion.passwordChangeRequired && consentimiento && !consentimiento.pendiente)
      void activarPush(sesion.sub, false).catch(() => undefined);
  }, [sesion, consentimiento?.pendiente]);

  const iniciar = async (email: string, password: string) => {
    adjuntoEnMemoria.borrar();
    const revision = ++revisionSesion.current;
    await revocacion.current;
    const dispositivoId = await obtenerDispositivoId();
    if (revision !== revisionSesion.current) throw new ErrorVisible("La sesión cambió. Vuelve a iniciar sesión.");
    const { data } = await api.post(Platform.OS === "web" ? "/auth/login-alumno-web" : "/auth/login", { email, password, dispositivoId });
    if (revision !== revisionSesion.current) throw new ErrorVisible("La sesión cambió. Vuelve a iniciar sesión.");
    if (!data.usuario.roles.includes("ALUMNO")) throw new ErrorVisible("Esta aplicación es exclusiva para alumnos. Usa el portal administrativo.");
    await establecerTokensSesion(data.accessToken, data.refreshToken);
    if (revision !== revisionSesion.current) return;
    const ahora = Date.now();
    ultimaActividadGuardada.current = ahora;
    ultimaActividadPersistida.current = ahora;
    ultimoAvisoServidor.current = ahora;
    guardarActividad(ahora);
    setAvisoCierre("");
    usuarioEnDesbloqueo.current = null;
    setBloqueoBiometrico(false);
    setSesion(data.usuario);
  };

  useEffect(() => {
    if (!sesion || sesion.passwordChangeRequired || Platform.OS === "web") return;
    const escuchar = () => {
      if (navegacion.isReady()) { Notifications.clearLastNotificationResponse(); navegacion.navigate("Inicio"); }
    };
    const sub = Notifications.addNotificationResponseReceivedListener(escuchar);
    return () => sub.remove();
  }, [sesion]);

  const finalizarSesionLocal = async (motivo: "manual" | "inactividad" = "manual") => {
    adjuntoEnMemoria.borrar();
    revisionSesion.current++;
    setListo(true);
    controlInactividad.current?.detener();
    controlInactividad.current = null;
    configurarCacheAcademica(null);
    const usuarioParaLimpiar = sesion?.sub ?? usuarioEnDesbloqueo.current;
    usuarioEnDesbloqueo.current = null;
    const borrarPreferenciaPush = usuarioParaLimpiar !== null
      ? limpiarPreferenciaPushLocal(usuarioParaLimpiar) : Promise.resolve();
    const borrarTokens = eliminarTokensSesion();
    const borrarActividad = persistenciaActividad.current.borrar();
    setMenuAbierto(false);
    setSesion(null);
    setBloqueoBiometrico(false);
    consultaConsentimiento.current = null;
    setConsentimiento(null);
    setAvisoCierre(motivo === "inactividad"
      ? "La sesión se cerró tras 30 minutos sin actividad. Ingresa nuevamente." : "");
    if (Platform.OS !== "web") await Notifications.dismissAllNotificationsAsync().catch(() => undefined);
    try {
      await borrarTokens;
    } finally {
      await Promise.all([borrarActividad, borrarPreferenciaPush]);
    }
  };

  const cerrar = async (motivo: "manual" | "inactividad" = "manual") => {
    adjuntoEnMemoria.borrar();
    const revision = ++revisionSesion.current;
    setListo(true);
    const [token, refresh] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY).catch(() => null),
      SecureStore.getItemAsync(REFRESH_KEY).catch(() => null),
    ]);
    if (revision !== revisionSesion.current) return;
    const cierreLocal = finalizarSesionLocal(motivo);
    // Esperar antes de un nuevo login para que un refresh de cierre no sobrescriba su cookie.
    revocacion.current = (async () => {
      if ((!token && !refresh) || typeof fetch !== "function") return;
      const control = new AbortController();
      const limite = setTimeout(() => control.abort(), 5000);
      try {
        const origen = api.defaults.baseURL;
        const retirar = (acceso: string) => fetch(`${origen}/auth/logout`, {
          method: "POST", credentials: Platform.OS === "web" ? "include" : "omit", signal: control.signal,
          headers: { Authorization: `Bearer ${acceso}`, "x-portal": Platform.OS === "web" ? "WEB" : "MOVIL" },
        });
        const respuesta = token ? await retirar(token) : null;
        if (respuesta && respuesta.status !== 401) return;
        if (!refresh && Platform.OS !== "web") return;
        const renovacion = await fetch(`${origen}/auth/refresh`, {
          method: "POST", credentials: Platform.OS === "web" ? "include" : "omit", signal: control.signal,
          headers: { "x-portal": Platform.OS === "web" ? "WEB" : "MOVIL", "Content-Type": "application/json" },
          body: JSON.stringify(Platform.OS === "web" ? {} : { refreshToken: refresh }),
        });
        if (!renovacion.ok) return;
        const datos: { accessToken?: string } = await renovacion.json();
        if (datos.accessToken) await retirar(datos.accessToken);
      } catch {
        // El cierre local se completa aunque la API no esté disponible.
      } finally {
        clearTimeout(limite);
      }
    })();
    await cierreLocal;
  };

  const bloquearSesion = (usuarioId: number) => {
    adjuntoEnMemoria.alBloquear(usuarioId);
    revisionSesion.current++;
    controlInactividad.current?.detener();
    controlInactividad.current = null;
    configurarCacheAcademica(null);
    usuarioEnDesbloqueo.current = usuarioId;
    consultaConsentimiento.current = null;
    setConsentimiento(null);
    setMenuAbierto(false);
    setSesion(null);
    setErrorInicio("");
    setListo(true);
    setBloqueoBiometrico(true);
  };

  useEffect(() => {
    if (!sesion?.sub) return;
    const control = crearControlInactividad(
      () => {
        if (Platform.OS === "web") { void cerrar("inactividad"); return; }
        setBloqueoBiometrico(true);
        void preferenciaBiometrica().then((usuarioId) => {
          if (controlInactividad.current !== control) return;
          if (usuarioId === sesion.sub) bloquearSesion(sesion.sub);
          else void cerrar("inactividad");
        }).catch(() => { if (controlInactividad.current === control) void cerrar("inactividad"); });
      },
      Date.now, setTimeout, clearTimeout, ultimaActividadGuardada.current,
    );
    controlInactividad.current = control;
    let comprobacionBloqueo = 0;
    setConsultandoBloqueo(false);
    const app = AppState.addEventListener("change", (estado) => {
      if (estado === "active") {
        control.comprobar();
        if (!sesion.passwordChangeRequired && controlInactividad.current === control) void consultarConsentimiento();
      }
      else {
        guardarActividad(control.ultimaActividad());
        if (Platform.OS !== "web") {
          // El selector nativo también pone la app en segundo plano. Mantener
          // el árbol montado mientras se consulta la preferencia evita perder
          // su resultado al volver, sin mostrar contenido privado.
          const comprobacion = ++comprobacionBloqueo;
          setConsultandoBloqueo(true);
          const sigueVigente = () => controlInactividad.current === control && comprobacion === comprobacionBloqueo;
          void preferenciaBiometrica().then((usuarioId) => {
            if (!sigueVigente()) return;
            if (usuarioId === sesion.sub) bloquearSesion(sesion.sub);
            setConsultandoBloqueo(false);
          }).catch(() => { if (sigueVigente()) setConsultandoBloqueo(false); });
        }
      }
    });
    const atras = BackHandler.addEventListener("hardwareBackPress", () => {
      registrarInteraccion();
      return false;
    });
    return () => {
      control.detener();
      if (controlInactividad.current === control) controlInactividad.current = null;
      app.remove();
      atras.remove();
    };
  }, [sesion?.sub, sesion?.passwordChangeRequired, consultarConsentimiento]);

  const registrarInteraccion = () => {
    const control = controlInactividad.current;
    if (!control) return;
    control.actividad();
    const fecha = control.ultimaActividad();
    if (sesion?.sub && debeNotificarActividad(ultimoAvisoServidor.current, fecha)) {
      ultimoAvisoServidor.current = fecha;
      void api.post("/auth/actividad").catch(() => undefined);
    }
    if (fecha - ultimaActividadPersistida.current >= 5000) {
      ultimaActividadPersistida.current = fecha;
      guardarActividad(fecha);
    }
  };

  const interaccionActual = useRef(registrarInteraccion);
  interaccionActual.current = registrarInteraccion;
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const actividad = () => interaccionActual.current();
    document.addEventListener("keydown", actividad);
    document.addEventListener("pointerdown", actividad);
    return () => { document.removeEventListener("keydown", actividad); document.removeEventListener("pointerdown", actividad); };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web" || !listo || sesion || errorInicio) return;
    // Mantener un destino directo durante el acceso y consentimiento.
    if (window.location.pathname === "/") window.history.replaceState(window.history.state, "", "/login");
    document.title = "Acceso · Portal del alumno IUA";
  }, [listo, sesion, errorInicio]);

  if (!listo || !marcaLista || (usuarioRuta && rutaInicial?.usuario!==usuarioRuta)) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colores.papel,
        }}
      >
        <ActivityIndicator
          color={marca.colorPrimario}
          accessibilityLabel="Cargando aplicación"
        />
      </View>
    );
  }

  if (bloqueoBiometrico) return (
    <MarcaContext.Provider value={{ marca }}>
      <View style={{ flex: 1, justifyContent: "center", padding: 28, gap: 20, backgroundColor: colores.papel }}>
        <Text accessibilityRole="header" style={{ fontSize: 28, fontWeight: "700", color: colores.tinta }}>Tu espacio escolar</Text>
        <Text style={{ fontSize: 16, color: colores.gris }}>Verifica tu huella o rostro para volver a consultar tu información. No guardamos datos biométricos.</Text>
        <TouchableOpacity accessibilityRole="button" onPress={() => void restaurarSesion()}
          style={{ backgroundColor: marca.colorPrimario, padding: 16, borderRadius: 12, minHeight: 52, justifyContent: "center" }}>
          <Text style={{ color: textoSobreFondo(marca.colorPrimario), fontWeight: "700", textAlign: "center" }}>Desbloquear con biometría</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={() => void cerrar()} style={{ minHeight: 48, justifyContent: "center" }}>
          <Text style={{ color: colores.tinta, textAlign: "center" }}>Cerrar sesión y usar otra cuenta</Text>
        </TouchableOpacity>
      </View>
    </MarcaContext.Provider>
  );

  if (sesion?.passwordChangeRequired)
    return (
      <CambioPasswordInicial
        guardar={async (actual, nueva) => {
          await api.post("/auth/cambiar-password", { actual, nueva });
          await finalizarSesionLocal();
        }}
      />
    );

  if (sesion && !sesion.passwordChangeRequired && (consentimiento === null || consentimiento.pendiente)) {
    return <MarcaContext.Provider value={{ marca }}><View style={{ flex: 1, backgroundColor: colores.papel }}>
      {consentimiento?.pendiente ? <ConsentimientoInstitucional estado={consentimiento} actualizar={setConsentimiento} salir={() => void cerrar()} /> :
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 20 }}>
        <View style={{ width: "100%", maxWidth: 520, padding: 24, gap: 14, borderRadius: 16, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.linea }}>
          <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: "700" }}>Documentos institucionales</Text>
          {errorConsentimiento ? <>
            <Text accessibilityRole="alert" style={{ color: colores.gris }}>{errorConsentimiento}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={() => void consultarConsentimiento()} style={{ minHeight: 48, borderRadius: 10, justifyContent: "center", alignItems: "center", backgroundColor: colores.pizarra }}>
              <Text style={{ color: colores.sobrePrimario, fontWeight: "700" }}>Reintentar</Text>
            </TouchableOpacity>
          </> : <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <ActivityIndicator accessibilityLabel="Comprobando consentimiento" color={colores.enlace} />
            <Text>Verificando tus documentos…</Text>
          </View>}
          <TouchableOpacity accessibilityRole="button" onPress={() => void cerrar()} style={{ minHeight: 48, justifyContent: "center", alignItems: "center" }}>
            <Text style={{ color: colores.enlace }}>Cerrar sesión</Text>
          </TouchableOpacity>
        </View>
      </View>}
    </View></MarcaContext.Provider>;
  }

  if (errorInicio) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          backgroundColor: colores.papel,
        }}
      >
        <Text
          accessibilityRole="alert"
          style={{
            color: colores.peligro,
            textAlign: "center",
            marginBottom: 16,
          }}
        >
          No se pudo comprobar tu sesión. {errorInicio}
        </Text>
        <TouchableOpacity
          onPress={() => {
            void restaurarSesion();
          }}
          accessibilityRole="button"
          accessibilityLabel="Reintentar sesión"
          style={{ backgroundColor: marca.colorPrimario, padding: 14 }}
        >
          <Text style={{ color: textoSobreFondo(marca.colorPrimario) }}>
            Reintentar
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <MarcaContext.Provider value={{ marca }}>
      <SesionContext.Provider value={{ sesion, iniciar, cerrar, finalizarSesionLocal, adjuntoEnMemoria }}>
        <SafeAreaView
          key={sesion ? `portal-${sesion.sub}` : "acceso"}
          style={{ flex: 1, minHeight: 0, overflow: "hidden", backgroundColor: sesion ? colores.papel : colores.pizarra, opacity: consultandoBloqueo ? 0 : 1 }}
          edges={sesion ? ["left", "right", "top"] : ["left", "right", "top", "bottom"]}
          onTouchStart={registrarInteraccion}
          accessibilityElementsHidden={consultandoBloqueo}
          importantForAccessibility={consultandoBloqueo ? "no-hide-descendants" : "auto"}
          pointerEvents={consultandoBloqueo ? "none" : "auto"}
        >
          <AlertasWeb />
          <StatusBar style={(sesion ? oscuro : colores.sobrePrimario === "#ffffff") ? "light" : "dark"} />
          {sesion ? (
            <NavigationContainer<PortalAlumnoParamList>
              key={sesion.sub}
              ref={navegacion}
              theme={tema}
              onReady={() => {
                if (Platform.OS !== "web" && Notifications.getLastNotificationResponse()) { Notifications.clearLastNotificationResponse(); navegacion.navigate("Inicio"); }
              }}
              linking={Platform.OS === "web" ? enlacesPortalAlumno : undefined}
              initialState={Platform.OS === "web" ? undefined : rutaInicial?.estado}
              onStateChange={estado=>{if (Platform.OS !== "web") void guardarRutaAlumno(sesion.sub,estado).catch(()=>undefined);}}
            >
              <IdentidadAlumnoContext.Provider value={identidadAlumno?.usuarioId === sesion.sub ? identidadAlumno : {}}>
                <CabeceraAlumno
                  escritorio={escritorio}
                  menuAbierto={menuAbierto}
                  alternarMenu={() => setMenuAbierto(v => !v)}
                  abrirPerfil={() => { if (navegacion.isReady()) navegacion.navigate("Perfil", { screen: "MiPerfil", pop: true }); }}
                />
                <AnchoPortalContext.Provider value={escritorio ? width - (menuAbierto ? 264 : 88) : width}>
                  <Tab.Navigator
                    backBehavior={Platform.OS === "web" ? "fullHistory" : "firstRoute"}
                    tabBar={props => (
                      <NavegacionAlumno
                        {...props}
                        escritorio={escritorio}
                        menuAbierto={menuAbierto}
                        cerrarMenu={() => setMenuAbierto(false)}
                      />
                    )}
                    screenOptions={{
                      headerShown: false,
                      tabBarPosition: escritorio ? "left" : "bottom",
                      sceneStyle: { backgroundColor: colores.papel, width: "100%", minWidth: 0 },
                      tabBarStyle: escritorio ? { width: menuAbierto ? 264 : 88 } : undefined,
                    }}
                  >
                    <Tab.Screen name="Inicio" component={InicioScreen} />
                    <Tab.Screen name="Materias" component={MateriasConTareas} />
                    <Tab.Screen name="Calificaciones" options={{ tabBarLabel: "Notas" }}>
                       {() => <CalificacionesScreen abrirCarrera={() => navegacion.navigate("Perfil", { screen: "MiCarrera", initial: false })} />}
                     </Tab.Screen>
                    <Tab.Screen name="Pagos" component={EstadoCuentaScreen} options={{ title: "Mis finanzas", tabBarLabel: "Finanzas" }} />
                    <Tab.Screen name="Calendario" component={CalendarioAlumnoScreen} />
                    <Tab.Screen name="Tramites" component={TramitesAlumnoScreen} />
                    <Tab.Screen name="Perfil" component={PerfilConDocumentos} />
                  </Tab.Navigator>
                </AnchoPortalContext.Provider>
              </IdentidadAlumnoContext.Provider>
            </NavigationContainer>
          ) : <LoginScreen aviso={avisoCierre} />}
          {sesion && <RecorridoAlumno key={sesion.sub} usuarioId={sesion.sub} navegar={(pantalla, paso) => {
            if (!navegacion.isReady()) return;
            if (pantalla === "Materias") navegacion.navigate("Materias", { screen: paso?.subpantalla ?? "MisMaterias", initial: false });
            else if (pantalla === "Tramites") navegacion.navigate("Tramites", { vista: paso?.vista ?? "tramites" });
            else navegacion.navigate(pantalla);
          }} />}
        </SafeAreaView>
      </SesionContext.Provider>
    </MarcaContext.Provider>
  );
}

/** Se empaqueta la fuente OFL en el APK/IPA: sin peticiones de red para renderizar Onest. */
export default function App() {
  const [fuenteLista, errorFuente] = useFonts({
    Onest: require("./src/assets/fonts/OnestVariable.ttf"),
  });
  const [marca, setMarca] = useState(MARCA_POR_DEFECTO);
  const sistema = useColorScheme();
  const [modo, setModo] = useState<ModoAlumno>(() => {
    const anterior = Platform.OS === "web" ? leerPreferencia("escolar_apariencia") : null;
    return anterior === "oscuro" || anterior === "claro" ? anterior : "sistema";
  });
  useEffect(() => {
    if (Platform.OS === "web") return;
    let vigente = true;
    void SecureStore.getItemAsync("escolar_apariencia").then((valor) => {
      if (vigente && (valor === "oscuro" || valor === "claro")) setModo(valor);
    }).catch(() => undefined);
    return () => { vigente = false; };
  }, []);
  const cambiarModo = useCallback((valor: ModoAlumno) => {
    setModo(valor);
    if (Platform.OS === "web") guardarPreferencia("escolar_apariencia", valor);
    else void SecureStore.setItemAsync("escolar_apariencia", valor).catch(() => undefined);
  }, []);
  const oscuro = modo === "oscuro" || (modo === "sistema" && sistema === "dark");
  const tema = useMemo(() => ({
    colores: paletaAlumno(marca, oscuro), oscuro, modo, setModo: cambiarModo,
  }), [marca, oscuro, modo, cambiarModo]);
  if (!fuenteLista && !errorFuente) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: coloresIniciales.papel,
        }}
      >
        <ActivityIndicator
          accessibilityLabel="Preparando tipografía"
          color={coloresIniciales.pizarra}
        />
      </View>
    );
  }
  return (
    <FuenteContext.Provider value={fuenteLista}>
      <TemaAlumnoContext.Provider value={tema}>
        <SafeAreaProvider><AppInterna marca={marca} setMarca={setMarca} /></SafeAreaProvider>
      </TemaAlumnoContext.Provider>
    </FuenteContext.Provider>
  );
}
