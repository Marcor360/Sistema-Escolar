import { BotonEnlace } from '../components/BotonEnlace';
import { BandejaAvisos } from '../components/BandejaAvisos';
import { AvisoActualizacion } from '../components/AvisoActualizacion';
import { useTemaAlumno, useEstilosAlumno, type ColoresAlumno } from "../tema-alumno";
import { PendientesBoletas } from '../components/PendientesBoletas';
import { useDisenoAlumno } from "../use-diseno-alumno";
import { PendientesAlumno } from '../components/PendientesAlumno';
import { crearControlLectura } from "../api/lectura-vigente";
import { etiquetaAlumno } from "../utils/etiquetas-alumno";
import { fechaHoraEscolar } from "../utils/fecha-evento";
import {
  obtenerResumenInicio,
  type AvisoInicio,
  type EventoInicio,
} from "./inicio-resumen";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "../components/Texto";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import type { PortalAlumnoParamList } from "../utils/enlaces-portal-alumno";
import { api, mensajeDeError } from "../api/client";
import { useSesion } from "../sesion";
import { pesos } from "../formato";
import { useMarca } from "../marca";
import { IconoAlumno, type NombreIconoAlumno } from '../components/IconoAlumno';
import { useIdentidadAlumno } from '../portal-alumno';
import { useBase, Sello, Tarjeta } from "./comunes";

const SEPARACION = 12;

export default function InicioScreen() {
  const base = useBase();
  const { colores } = useTemaAlumno();
  const estilos = useEstilosAlumno(crearEstilos);
  const diseno = useDisenoAlumno();
  const { marca } = useMarca();
  const { fontScale } = useWindowDimensions();
  const { matricula } = useIdentidadAlumno();
  const { sesion } = useSesion();
  const navigation = useNavigation<NavigationProp<PortalAlumnoParamList>>();
  const [saldo, setSaldo] = useState<number | null>(null);
  const [avisos, setAvisos] = useState<AvisoInicio[] | null>(null);
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const [eventos, setEventos] = useState<EventoInicio[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [cargaInicialCompleta, setCargaInicialCompleta] = useState(false);
  const [error, setError] = useState("");

  const lectura = useRef(crearControlLectura());
  const cargar = useCallback(() => {
    setError("");
    setCargando(true);
    const hoy = new Date().toISOString();
    const en30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    void lectura.current.cargar(
      () => obtenerResumenInicio(hoy, en30),
      (datos) => {
        setSaldo(datos.saldo);
        setAvisos(datos.avisos);
        setEventos(datos.eventos);
        setError(
          datos.errores.length > 0
            ? `No se pudo actualizar: ${datos.errores.join(", ")}. Desliza para reintentar.`
            : "",
        );
        setCargaInicialCompleta(true);
      },
      (fallo) => setError(mensajeDeError(fallo)),
      () => setCargando(false),
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
      return () => lectura.current.invalidar();
    }, [cargar]),
  );

  const marcarAvisoLocal = (id: number) => setAvisos(previos => previos?.map(a => a.id === id ? { ...a, leida: true } : a) ?? null);

  const leerAviso = async (aviso: AvisoInicio) => {
    if (aviso.leida) return;
    try {
      await api.patch(`/notificaciones/${aviso.id}/leer`);
      marcarAvisoLocal(aviso.id);
    } catch (fallo) {
      setError(mensajeDeError(fallo));
    }
  };

  const servicios: { titulo: string; etiqueta: string; icono: NombreIconoAlumno; abrir: () => void }[] = [
    { titulo: 'Mi aula', etiqueta: 'Materias y tareas', icono: 'aula', abrir: () => navigation.navigate('Materias') },
    { titulo: 'Mis calificaciones', etiqueta: 'Ver últimas calificaciones', icono: 'chart', abrir: () => navigation.navigate('Calificaciones') },
    { titulo: 'Mis asistencias', etiqueta: 'Consultar mis asistencias', icono: 'check', abrir: () => navigation.navigate('Tramites', { vista: 'asistencias' }) },
    { titulo: 'Horario y calendario', etiqueta: 'Consultar horario y calendario', icono: 'calendar', abrir: () => navigation.navigate('Calendario') },
    { titulo: 'Mis finanzas', etiqueta: 'Estado de cuenta', icono: 'wallet', abrir: () => navigation.navigate('Pagos') },
    { titulo: 'Ventanilla de trámites', etiqueta: 'Ventanilla de trámites', icono: 'document', abrir: () => navigation.navigate('Tramites', { vista: 'tramites' }) },
    { titulo: 'Mi carrera', etiqueta: 'Consultar mi carrera', icono: 'book', abrir: () => navigation.navigate('Perfil', { screen: 'MiCarrera', initial: false }) },
    { titulo: 'Mis documentos', etiqueta: 'Consultar mis documentos', icono: 'document', abrir: () => navigation.navigate('Perfil', { screen: 'MisDocumentos', initial: false }) },
  ];
  const interior = diseno.anchoContenido - diseno.lateral * 2;
  const porFila = fontScale > 1.3 ? 1 : diseno.columnas === 1 ? 2 : 4;
  const anchoServicio = Math.floor((interior - (porFila - 1) * SEPARACION) / porFila);
  const anchoMitad = diseno.columnas === 1 ? interior : Math.floor((interior - SEPARACION) / 2);
  return (
    <ScrollView contentContainerStyle={[base.contenidoLista, diseno.contenidoScroll]} style={[base.pantalla, diseno.pantallaScroll]}
      refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} />}>
      <View style={[estilos.saludoFila, diseno.columnas === 1 && { alignItems: 'flex-start', gap: 16 }]}>
        <View style={[estilos.avatar, diseno.columnas === 1 && { width: 56, height: 56, borderRadius: 28 }]}><IconoAlumno nombre="user" tamano={diseno.columnas > 1 ? 56 : 36} color={colores.gris} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[estilos.saludo, diseno.columnas === 1 && { fontSize: 27, lineHeight: 34 }]} accessibilityRole="header">Hola, {sesion?.nombre.split(' ')[0] || 'bienvenido'}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Consultar mi perfil" onPress={() => navigation.navigate('Perfil', { screen: 'MiPerfil', pop: true })} style={estilos.perfilEnlace}>
            <Text style={[estilos.enlace, { color: colores.enlace }]}>Ver mi perfil</Text><IconoAlumno nombre="chevron" tamano={14} color={colores.enlace} />
          </TouchableOpacity>
          <Text style={base.secundario}>{matricula ? `Matrícula: ${matricula}` : marca.nombreInstitucion}</Text>
        </View>
      </View>

      <AvisoActualizacion />
      {error !== '' && <View accessibilityRole="alert" style={estilos.error}><Text style={base.errorTexto}>{error}</Text>
        <TouchableOpacity style={base.botonAccesible} onPress={cargar} accessibilityRole="button" accessibilityLabel="Reintentar cargar inicio"><Text style={[estilos.enlace, { color: colores.enlace }]}>Reintentar</Text></TouchableOpacity>
      </View>}
      {!cargaInicialCompleta && !error && <ActivityIndicator accessibilityLabel="Cargando inicio" />}
      <View style={estilos.grilla}>
        <View style={{ width: anchoMitad }}>
          <PendientesAlumno />
        </View>
        <View style={{ width: anchoMitad }}>
          <PendientesBoletas />
          {cargaInicialCompleta && <View style={estilos.saldo}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={estilos.saldoEtiqueta}>MI ESTADO DE CUENTA</Text><IconoAlumno nombre="wallet" color={colores.sobrePrimarioOscuro} /></View>
            <Text style={estilos.saldoValor}>{saldo === null ? '—' : pesos(saldo)}</Text>
            <Text style={estilos.saldoDetalle}>{saldo === null ? 'No se pudo consultar tu saldo. Abre Estado de cuenta para reintentar.' : saldo > 0 ? 'Saldo pendiente por cubrir' : saldo === 0 ? 'No tienes saldo pendiente.' : 'Consulta el detalle de tu saldo a favor en Estado de cuenta.'}</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Consultar detalle de mi saldo" onPress={() => navigation.navigate('Pagos')} style={estilos.saldoBoton}><Text style={{ color: colores.sobrePrimarioOscuro, fontSize: 12, fontWeight: '600' }}>Ver estado de cuenta</Text><IconoAlumno nombre="arrow" color={colores.sobrePrimarioOscuro} tamano={18} /></TouchableOpacity>
          </View>}
        </View>
      </View>
      <Text accessibilityRole="header" style={estilos.subtitulo}>Servicios</Text>
      <View style={estilos.grilla}>
        {servicios.map(servicio => <TouchableOpacity key={servicio.etiqueta} accessibilityRole="button" accessibilityLabel={servicio.etiqueta}
          onPress={servicio.abrir} style={[estilos.servicio, { width: anchoServicio }]}>
          <View style={estilos.iconoServicio}><IconoAlumno nombre={servicio.icono} color={colores.enlace} tamano={21} /></View>
          <Text style={estilos.servicioTexto}>{servicio.titulo}</Text>
        </TouchableOpacity>)}
      </View>
      <Text accessibilityRole="header" style={estilos.subtitulo}>Avisos</Text>
      {!historialAbierto && cargaInicialCompleta && avisos === null && <Text style={base.secundario}>Avisos no disponibles. Intenta actualizar.</Text>}
      {!historialAbierto && cargaInicialCompleta && avisos?.length === 0 && <Tarjeta><View style={estilos.vacioFila}><IconoAlumno nombre="bell" color={colores.gris} /><Text style={base.secundario}>Sin avisos por ahora.</Text></View></Tarjeta>}
      {!historialAbierto && cargaInicialCompleta && avisos?.slice(0, 3).map(aviso => <TouchableOpacity key={aviso.id} onPress={() => leerAviso(aviso)} accessibilityRole="button"
        accessibilityLabel={`Aviso: ${aviso.titulo}. ${aviso.leida ? 'Ya leído' : 'Marcar como leído'}`} accessibilityState={{ disabled: aviso.leida }} disabled={aviso.leida}>
        <View style={[base.tarjeta, !aviso.leida && { borderLeftWidth: 3, borderLeftColor: marca.colorAcento }]}>
          <Text style={base.tituloTarjeta}>{aviso.titulo}</Text><Text style={base.secundario}>{aviso.mensaje}</Text>
          <Text style={estilos.fecha}>{fechaHoraEscolar(aviso.createdAt)}{aviso.leida ? '' : ' · Toca para marcar como leído'}</Text>
          {!aviso.leida && <Sello texto="Nuevo" tono="aviso" />}
        </View>
      </TouchableOpacity>)}
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: historialAbierto }} style={base.botonAccesible} onPress={() => setHistorialAbierto(abierto => !abierto)}>
        <Text style={[estilos.enlace, { color: colores.enlace }]}>{historialAbierto ? 'Cerrar historial de avisos' : 'Ver todos los avisos'}</Text>
      </TouchableOpacity>
      {historialAbierto && <BandejaAvisos key={sesion?.sub} alLeer={marcarAvisoLocal} />}
      <Text accessibilityRole="header" style={estilos.subtitulo}>Próximos eventos</Text>
      {cargaInicialCompleta && eventos === null && <Text style={base.secundario}>Calendario no disponible. Intenta actualizar.</Text>}
      {cargaInicialCompleta && eventos?.length === 0 && <Text style={base.secundario}>Sin eventos en los próximos 30 días.</Text>}
      {cargaInicialCompleta && eventos?.slice(0, 5).map(ev => <Tarjeta key={ev.id}><Text style={base.tituloTarjeta}>{ev.titulo}</Text><Text style={base.secundario}>{etiquetaAlumno(ev.tipo)} · {fechaHoraEscolar(ev.fechaInicio)}</Text></Tarjeta>)}
      <BotonEnlace titulo="Ver calendario completo" onPress={() => navigation.navigate('Calendario')} />
      <View style={estilos.pie}><Text style={estilos.fecha}>{marca.nombreInstitucion} · Portal del alumno</Text></View>
    </ScrollView>
  );
}

const crearEstilos = (colores: ColoresAlumno) => StyleSheet.create({
  saludoFila: { flexDirection: 'row', alignItems: 'center', gap: 24, padding: 18, marginBottom: 20, backgroundColor: colores.superficie, borderRadius: 16, borderWidth: 1, borderColor: colores.linea, borderLeftWidth: 4, borderLeftColor: colores.dorado },
  avatar: { width: 92, height: 92, borderRadius: 46, backgroundColor: colores.suave, alignItems: 'center', justifyContent: 'center' },
  saludo: { fontSize: 36, lineHeight: 45, letterSpacing: -1, color: colores.tinta, fontWeight: '700' },
  perfilEnlace: { flexDirection: 'row', gap: 5, alignItems: 'center', minHeight: 44, alignSelf: 'flex-start' },
  enlace: { fontSize: 13, fontWeight: '600' },
  subtitulo: { fontSize: 21, fontWeight: '700', letterSpacing: -.4, color: colores.tinta, marginTop: 12, marginBottom: 14 },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: SEPARACION, marginBottom: 12, alignItems: 'stretch' },
  servicio: { minHeight: 104, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.linea, borderRadius: 10, padding: 14, gap: 10 },
  iconoServicio: { width: 40, height: 40, backgroundColor: colores.suave, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  servicioTexto: { fontSize: 14, fontWeight: '600', color: colores.tinta },
  error: { borderWidth: 1, borderColor: colores.peligro, padding: 16, marginBottom: 24, borderRadius: 10, backgroundColor: colores.superficie },
  saldo: { backgroundColor: colores.pizarraOscuro, padding: 24, borderRadius: 12, marginBottom: 16 }, saldoEtiqueta: { color: colores.sobrePrimarioOscuro, fontSize: 10, fontWeight: '600', letterSpacing: 1.1 },
  saldoValor: { color: colores.sobrePrimarioOscuro, fontSize: 32, fontWeight: '600', marginTop: 18, fontVariant: ['tabular-nums'] }, saldoDetalle: { color: colores.sobrePrimarioOscuro, fontSize: 12, lineHeight: 20, marginTop: 5 },
  saldoBoton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colores.dorado, marginTop: 18, paddingTop: 12 },
  vacioFila: { flexDirection: 'row', alignItems: 'center', gap: 12 }, fecha: { color: colores.gris, fontSize: 12, marginTop: 8 }, pie: { marginTop: 36, borderTopWidth: 1, borderTopColor: colores.linea, paddingTop: 12, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
});
