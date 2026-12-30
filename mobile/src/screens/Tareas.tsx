import { useTemaAlumno, useEstilosAlumno, type ColoresAlumno } from "../tema-alumno";
import { useDisenoAlumno } from "../use-diseno-alumno";
import { Paginador } from "../components/Paginador";
import { crearControlLectura } from "../api/lectura-vigente";
import { validarArchivoEntrega } from "../utils/archivos-entrega";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  FlatList,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  View,
} from "react-native";
import { Text } from "../components/Texto";
import { UltimaActualizacion } from "../components/UltimaActualizacion";
import { BotonEnlace } from "../components/BotonEnlace";
import { etiquetaAlumno, etiquetaParcial } from "../utils/etiquetas-alumno";
import { fechaHoraEscolar, plazoEntrega } from "../utils/fecha-evento";
import { useFocusEffect } from "@react-navigation/native";
import * as DocumentPicker from "expo-document-picker";
import { api, archivosBase, mensajeDeError } from "../api/client";
import { resolverEnlacePrivado } from "../api/enlaces-privados";
import { tipografia, textoSobreFondo } from "../theme";
import { useSesion } from "../sesion";
import { leerBorrador, guardarBorrador, type BorradorTarea } from "../utils/borrador-tarea";
import { useMarca } from "../marca";
import {
  GuiaPantalla,
  useBase,
  ErrorCarga,
  Sello,
  Tarjeta,
  Vacio,
} from "./comunes";

interface Tarea {
  id: number;
  titulo: string;
  descripcion?: string | null;
  tipo: string;
  parcial: number;
  fechaEntrega: string | null;
  grupoMateria?: { materia?: { clave: string; nombre: string } };
  entrega: {
    id?: number;
    archivoNombre?: string | null;
    fechaEntregado?: string | null;
    estatus: string;
    calificacion: number | null;
    escalaMaxima?: number;
    comentarioDocente?: string | null;
    comentarioAlumno?: string | null;
    respuestaTexto?: string | null;
  } | null;
}

/** Las pendientes van primero; dentro de cada grupo se respeta el orden de la API. */
const separarPorEntrega = (tareas: Tarea[]) => [
  ...tareas.filter((t) => !t.entrega),
  ...tareas.filter((t) => t.entrega),
];

type ContextoTarea={pagina?:number;tareaId?:number};
export default function TareasScreen({route,navigation}:{route?:{params?:ContextoTarea};navigation?:{setParams:(p:ContextoTarea)=>void}}={}) {
  const {sesion, adjuntoEnMemoria}=useSesion();
  const usuario=sesion?.sub;
  const restaurar=useRef(route?.params?.tareaId);
  const recordar=(tareaId:number)=>{restaurar.current=tareaId;if(route?.params?.tareaId!==tareaId)navigation?.setParams({pagina,tareaId});};
  // Sin elección del alumno, el detalle solo se abre cuando hay una única tarea.
  const [abierta, setAbierta] = useState<number | null | undefined>(route?.params?.tareaId);
  const base = useBase();
  const { colores } = useTemaAlumno();
  const estilos = useEstilosAlumno(crearEstilos);
  const diseno = useDisenoAlumno();
  const { marca } = useMarca();
  const [pagina, setPagina] = useState(route?.params?.pagina??1),
    [total, setTotal] = useState(0);
  const [tareas, setTareas] = useState<Tarea[]>([]);
  useEffect(() => {
    setTareas([]);
    setTotal(0);
  }, [pagina]);
  const [cargando, setCargando] = useState(false);
  const [cargaInicialCompleta, setCargaInicialCompleta] = useState(false);
  const [datosVigentes, setDatosVigentes] = useState(false);
  const [fechaConsulta, setFechaConsulta] = useState(0);
  const [error, setError] = useState("");
  const [ultimaActualizacion, setUltimaActualizacion] = useState<string | null>(
    null,
  );
  const borradoresRef = useRef<Record<number, BorradorTarea>>({});
  const [borradores, setBorradores] = useState(borradoresRef.current);
  const [fase, setFase] = useState("");
  function editar(id: number, parche: Partial<BorradorTarea>) {
    recordar(id);
    const valor = { ...borradoresRef.current[id], ...parche };
    borradoresRef.current = { ...borradoresRef.current, [id]: valor };
    setBorradores(borradoresRef.current);
    if (usuario)
      void guardarBorrador(usuario, id, valor).catch(() => {
        if (activa.current) setError("No se pudo guardar el borrador en este dispositivo.");
      });
  }
  const [archivos, setArchivos] = useState<Record<number, DocumentPicker.DocumentPickerAsset>>({});
  const [entregandoId, setEntregandoId] = useState<number | null>(null);

  const activa = useRef(true);
  useEffect(() => {
    activa.current = true;
    return () => {
      activa.current = false;
    };
  }, []);

  useEffect(() => {
    if (!datosVigentes || !fechaConsulta) return;
    const timer = setTimeout(
      () => setDatosVigentes(false),
      Math.max(0, fechaConsulta + 5 * 60_000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [datosVigentes, fechaConsulta]);

  const vigencia = useRef(0);
  const vigente = () =>
    vigencia.current > 0 && Date.now() - vigencia.current < 5 * 60_000;
  const avisarDatosVencidos = () =>
    Alert.alert(
      "Actualiza tus tareas",
      "Debes actualizar tus tareas con conexión antes de entregar un archivo.",
    );
  const lectura = useRef(crearControlLectura());
  const cargar = useCallback(() => {
    setError("");
    vigencia.current = 0;
    setDatosVigentes(false);
    setCargando(true);
    void lectura.current.cargar(
      async () => {
        const { data } = await api.get<{ datos: Tarea[]; total: number }>("/alumnos/me/tareas/listado", {
          params: { pagina, porPagina: 10 },
        });
        const foco = restaurar.current;
        let tareas = data.datos;
        if (foco) {
          let tarea = tareas.find((t) => t.id === foco);
          if (!tarea) {
            try {
              tarea = (await api.get<Tarea>(`/alumnos/me/tareas/${foco}`)).data;
            } catch (e) {
              const status = (e as { response?: { status: number } }).response?.status;
              if (status !== 403 && status !== 404) throw e;
            }
          }
          if (tarea) tareas = [tarea, ...tareas.filter((t) => t.id !== foco)];
        }
        const locales: Record<number, BorradorTarea> = {};
        if (usuario)
          await Promise.all(
            tareas.map(async (t) => {
              const b = await leerBorrador(usuario, t.id).catch(() => null);
              if (b && t.entrega?.estatus !== "CALIFICADA") locales[t.id] = b;
            }),
          );
        return { data, locales, tareas };
      },
      (r) => {
        vigencia.current = Date.now();
        borradoresRef.current = { ...r.locales, ...borradoresRef.current };
        setBorradores(borradoresRef.current);
        setTareas(r.tareas);
        setTotal(r.data.total);
        setDatosVigentes(true);
        setFechaConsulta(Date.now());
        setUltimaActualizacion(fechaHoraEscolar(new Date().toISOString()));
        setCargaInicialCompleta(true);
      },
      (fallo) => {
        setDatosVigentes(false);
        setError(mensajeDeError(fallo));
      },
      () => setCargando(false),
    );
  }, [pagina,usuario]);

  useFocusEffect(
    useCallback(() => {
      cargar();
      return () => lectura.current.invalidar();
    }, [cargar]),
  );

  useEffect(() => {
    if (!adjuntoEnMemoria || !usuario || !datosVigentes || !fechaConsulta) return;
    const recuperar = () => {
      const id = restaurar.current;
      if (!activa.current || !id || Date.now() - fechaConsulta >= 5 * 60_000) return;
      if (!tareas.some((t) => t.id === id && t.entrega?.estatus !== "CALIFICADA")) return;
      const archivo = adjuntoEnMemoria.recuperar(usuario, id);
      if (archivo) setArchivos(previos => ({ ...previos, [id]: archivo }));
    };
    recuperar();
    return adjuntoEnMemoria.escuchar(recuperar);
  }, [adjuntoEnMemoria, usuario, tareas, datosVigentes, fechaConsulta]);

  const abrirEntregado = async (id: number) => {
    try {
      const { data } = await api.get<{ url: string }>(`/archivos/entregas/${id}/enlace`);
      if (activa.current) await Linking.openURL(resolverEnlacePrivado(archivosBase, data.url, "entrega", id));
    } catch (fallo) {
      if (activa.current) Alert.alert("No se pudo abrir el archivo", mensajeDeError(fallo));
    }
  };

  const entregaEnCurso = useRef(false);
  const comprobarDisponible = async (tarea: Tarea) => {
    // Evitar crear otra copia privada en caché cuando la API no está disponible.
    const { data: actual } = await api.get<Tarea>(`/alumnos/me/tareas/${tarea.id}`);
    if (!activa.current) return false;
    if (actual.entrega?.estatus === "CALIFICADA") {
      Alert.alert("Entrega no disponible", "La tarea ya fue calificada.");
      cargar();
      return false;
    }
    if (!vigente()) {
      avisarDatosVencidos();
      return false;
    }
    return true;
  };
  const elegirArchivo = async (tarea: Tarea) => {
    if (entregaEnCurso.current || !vigente() || tarea.entrega?.estatus === "CALIFICADA") return;
    recordar(tarea.id);
    setFase("Seleccionando archivo…");
    entregaEnCurso.current = true;
    setEntregandoId(tarea.id);
    let guardarSeleccion: ((archivo?: DocumentPicker.DocumentPickerAsset) => void) | undefined;
    try {
      // En web el selector necesita el gesto directo. En nativo validar antes de copiar a caché.
      if (Platform.OS !== "web" && !await comprobarDisponible(tarea)) return;
      if (Platform.OS !== "web" && usuario) guardarSeleccion = adjuntoEnMemoria?.iniciar(usuario, tarea.id);
      const resultado = await DocumentPicker.getDocumentAsync({
        base64: false,
        copyToCacheDirectory: true,
      });
      if (!resultado.canceled && Platform.OS === "web" && resultado.assets[0]?.uri.startsWith("blob:")) {
        URL.revokeObjectURL(resultado.assets[0].uri);
      }
      if (resultado.canceled || !resultado.assets[0]) {
        guardarSeleccion?.();
        return;
      }
      const archivo = resultado.assets[0];
      // En web usamos el File del selector, nunca una URL para descargar contenido.
      const problema = validarArchivoEntrega(Platform.OS === 'web'
        ? { name: archivo.name, size: archivo.file?.size ?? archivo.size }
        : archivo);
      if (problema) {
        guardarSeleccion?.();
        if (activa.current) Alert.alert("Archivo no válido", problema);
        return;
      }
      guardarSeleccion?.(archivo);
      if (!activa.current) return;
      if (!vigente()) {
        avisarDatosVencidos();
        return;
      }
      setArchivos(previos => ({ ...previos, [tarea.id]: archivo }));
    } catch (err) {
      guardarSeleccion?.();
      if (activa.current) Alert.alert("No se pudo seleccionar el archivo", mensajeDeError(err));
    } finally {
      entregaEnCurso.current = false;
      if (activa.current) setEntregandoId(null);
    }
  };
  const entregar = async (tarea: Tarea) => {
    if (!activa.current || entregaEnCurso.current) return;
    if (!vigente()) {
      avisarDatosVencidos();
      return;
    }
    const modo = borradores[tarea.id]?.modo ?? "ARCHIVO";
    const respuesta = (
      borradores[tarea.id]?.respuesta ??
      tarea.entrega?.respuestaTexto ??
      ""
    ).trim();
    if (modo === "TEXTO" && (!respuesta || respuesta.length > 3000)) {
      Alert.alert("Revisa tu respuesta", "Escribe entre 1 y 3000 caracteres.");
      return;
    }
    entregaEnCurso.current = true;
    try {
      setEntregandoId(tarea.id);
      setFase("Enviando entrega…");
      const form = new FormData();
      form.append("respuestaTexto", modo === "TEXTO" ? respuesta : "");
      const comentario = borradores[tarea.id]?.comentario?.trim();
      if (comentario) form.append("comentario", comentario);
      if (modo === "ARCHIVO") {
        const archivo = archivos[tarea.id];
        if (!archivo) return;
        if (Platform.OS === 'web') {
          if (!archivo.file) {
            Alert.alert('Archivo no disponible', 'Vuelve a elegir el archivo desde este dispositivo.');
            return;
          }
          form.append('archivo', archivo.file, archivo.name);
        } else {
          form.append("archivo", {
            uri: archivo.uri,
            name: archivo.name,
            type: archivo.mimeType ?? "application/octet-stream",
          } as unknown as Blob);
        }
      }

      await api.post(`/actividades/${tarea.id}/entrega`, form, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 300_000,
        onUploadProgress: ({ loaded, total }) => {
          if (activa.current)
            setFase(
              total && loaded >= total
                ? "Confirmando entrega…"
                : total
                  ? `Subiendo ${Math.floor((loaded * 100) / total)} %`
                  : "Subiendo…",
            );
        },
      });
      if (usuario) {
        adjuntoEnMemoria?.descartar(usuario, tarea.id);
        void guardarBorrador(usuario, tarea.id, null).catch(() => undefined);
      }
      if (!activa.current) return;
      const restantes = { ...borradoresRef.current };
      delete restantes[tarea.id];
      borradoresRef.current = restantes;
      setBorradores(restantes);
      setArchivos(previos => {
        const restantes = { ...previos };
        delete restantes[tarea.id];
        return restantes;
      });
      Alert.alert("Entrega enviada", `"${tarea.titulo}" quedó registrada.`);
      cargar();
    } catch (err) {
      if (activa.current)
        Alert.alert("No se pudo entregar", mensajeDeError(err));
    } finally {
      entregaEnCurso.current = false;
      if (activa.current) setEntregandoId(null);
    }
  };

  const envioBloqueado = (item: Tarea) => entregandoId !== null || !datosVigentes ||
    item.entrega?.estatus === "CALIFICADA" || (borradores[item.id]?.modo !== "TEXTO" && !archivos[item.id]);

  const solicitarEntrega = (tarea: Tarea) => {
    if (entregandoId !== null) return;
    if (!vigente()) {
      avisarDatosVencidos();
      return;
    }
    if (tarea.entrega?.estatus === "CALIFICADA") {
      Alert.alert(
        "Entrega calificada",
        "La entrega ya fue evaluada y no puede reemplazarse. Consulta al docente si necesitas una corrección.",
      );
      return;
    }
    if (tarea.entrega) {
      Alert.alert(
        "Reemplazar entrega",
        borradores[tarea.id]?.modo === "TEXTO"
          ? `Se actualizará la respuesta de "${tarea.titulo}". Si ya existe un adjunto, se conservará.`
          : `Se sustituirá el archivo anterior de "${tarea.titulo}". La entrega calificada no puede cambiarse.`,
        [
          { text: "Cancelar", style: "cancel" },
          {
            text:
              borradores[tarea.id]?.modo === "TEXTO"
                ? "Enviar respuesta"
                : "Reemplazar archivo",
            onPress: () => {
              void entregar(tarea);
            },
          },
        ],
      );
    } else {
      void entregar(tarea);
    }
  };

  const tono = (tarea: Tarea) => {
    if (!tarea.entrega) return plazoEntrega(tarea.fechaEntrega).vencido ? "mal" as const : "aviso" as const;
    return tarea.entrega.estatus === "TARDE" ? "aviso" as const : "ok" as const;
  };

  const ordenadas = separarPorEntrega(tareas);
  const primeraEntregada = ordenadas.find((t) => t.entrega)?.id;

  return (
    <View style={[base.pantalla, diseno.pantalla]}>
      <FlatList
        contentContainerStyle={base.contenidoLista}
        ListHeaderComponent={
          <>
            <GuiaPantalla
              titulo="Mis tareas"
              detalle="Abre una tarea para leer las instrucciones y entregarla."
            />
            {error !== "" && <ErrorCarga mensaje={error} reintentar={cargar} />}
            <UltimaActualizacion fecha={ultimaActualizacion} />
            <TouchableOpacity
              onPress={cargar}
              disabled={cargando}
              style={base.botonAccesible}
              accessibilityLabel="Actualizar tareas"
              accessibilityRole="button"
              accessibilityState={{ disabled: cargando, busy: cargando }}
            >
              <Text style={base.secundario}>
                {cargando ? "Actualizando tareas…" : "Actualizar tareas"}
              </Text>
            </TouchableOpacity>
            {tareas.length > 0 && !datosVigentes && (
              <Text accessibilityRole="alert" style={base.secundario}>
                Los datos de tus tareas pueden estar desactualizados. Actualiza
                antes de entregar.
              </Text>
            )}
            {total > 10 && (
              <Paginador
                pagina={pagina}
                total={total}
                ocupado={cargando || entregandoId !== null}
                cambiar={p=>{restaurar.current=undefined;navigation?.setParams({pagina:p,tareaId:undefined});setPagina(p);}}
              />
            )}
          </>
        }
        keyboardShouldPersistTaps="handled"
        data={ordenadas}
        keyExtractor={(t) => String(t.id)}
        refreshControl={
          <RefreshControl refreshing={cargando} onRefresh={cargar} />
        }
        ListEmptyComponent={
          cargaInicialCompleta && !error ? (
            <Vacio mensaje="Aún no tienes tareas. Aparecerán aquí cuando tus maestros las publiquen." />
          ) : !cargaInicialCompleta && !error ? (
            <ActivityIndicator accessibilityLabel="Cargando tareas" />
          ) : null
        }
        renderItem={({ item }) => {
          const plazo = plazoEntrega(item.fechaEntrega);
          const calificada = item.entrega?.estatus === "CALIFICADA";
          const desplegada = abierta === undefined ? tareas.length === 1 : abierta === item.id;
          const accion = !item.entrega ? "Ver y entregar" : calificada ? "Ver resultado" : "Ver mi entrega";
          return <>
          {(item.id === ordenadas[0].id || item.id === primeraEntregada) &&
            <Text accessibilityRole="header" style={estilos.grupo}>{item.entrega ? "Entregadas" : "Por entregar"}</Text>}
          <Tarjeta>
            <Text style={base.tituloTarjeta}>{item.titulo}</Text>
            {item.grupoMateria?.materia && <Text style={base.secundario}>{item.grupoMateria.materia.nombre}</Text>}
            <Text style={[base.secundario, !item.entrega && plazo.vencido && { color: colores.peligro }]}>
              {etiquetaAlumno(item.tipo)} · {etiquetaParcial(item.parcial)} · {plazo.texto}
            </Text>
            <Sello
              texto={
                item.entrega
                  ? `${etiquetaAlumno(item.entrega.estatus)}${item.entrega.calificacion !== null ? ` · ${item.entrega.calificacion} / ${item.entrega.escalaMaxima ?? 100}` : ""}`
                  : "Sin entregar"
              }
              tono={tono(item)}
            />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${desplegada ? "Ocultar detalle" : accion}: ${item.titulo}`}
              aria-expanded={desplegada} accessibilityState={{ expanded: desplegada }}
              onPress={() => setAbierta(desplegada ? null : item.id)}
              style={[base.botonAccesible, estilos.alternar]}>
              <Text style={{ color: colores.enlace, fontWeight: "700" }}>{desplegada ? "Ocultar detalle" : accion}</Text>
            </TouchableOpacity>
            {desplegada && <>
            <Text accessibilityRole="header" style={estilos.apartado}>Instrucciones</Text>
            <Text>{item.descripcion?.trim() || "El maestro no agregó instrucciones."}</Text>
            {item.entrega && <>
              <Text accessibilityRole="header" style={estilos.apartado}>Mi entrega</Text>
              {item.entrega.fechaEntregado && <Text style={base.secundario}>Enviada: {fechaHoraEscolar(item.entrega.fechaEntregado)}</Text>}
              {item.entrega.archivoNombre && <Text>{item.entrega.archivoNombre}</Text>}
              {item.entrega.archivoNombre && item.entrega.id && <BotonEnlace titulo="Abrir mi archivo"
                etiqueta={`Abrir mi archivo: ${item.titulo}`} onPress={() => { void abrirEntregado(item.entrega!.id!); }} />}
              {item.entrega.respuestaTexto && <Text>Respuesta enviada: {item.entrega.respuestaTexto}</Text>}
              {!!item.entrega.comentarioAlumno && <Text>Tu comentario: {item.entrega.comentarioAlumno}</Text>}
              {item.entrega.comentarioDocente && <Text>Comentarios del profesor: {item.entrega.comentarioDocente}</Text>}
              {calificada && <Text style={base.secundario}>Ya fue evaluada y no se puede cambiar. Esta nota es de la tarea; la calificación oficial está en Mis calificaciones.</Text>}
            </>}
            {!calificada && <>
              <Text accessibilityRole="header" style={estilos.apartado}>{item.entrega ? "Cambiar mi entrega" : "Entregar"}</Text>
              <View
                style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}
                accessibilityRole="radiogroup"
                accessibilityLabel={`Tipo de entrega: ${item.titulo}`}
              >
                {(["ARCHIVO", "TEXTO"] as const).map((modo) => (
                  <TouchableOpacity
                    key={modo}
                    accessibilityRole="radio" aria-checked={(borradores[item.id]?.modo ?? "ARCHIVO") === modo}
                    accessibilityLabel={`${modo === "ARCHIVO" ? "Adjuntar archivo" : "Escribir respuesta"}: ${item.titulo}`}
                    accessibilityState={{
                      checked: (borradores[item.id]?.modo ?? "ARCHIVO") === modo,
                      disabled:
                        entregandoId !== null,
                    }}
                    disabled={
                      entregandoId !== null
                    }
                    style={[base.botonAccesible, { borderRadius: 8, borderWidth: 1, borderColor: (borradores[item.id]?.modo ?? "ARCHIVO") === modo ? colores.enlace : colores.linea }]}
                    onPress={() =>
                      editar(item.id,{modo})
                    }
                  >
                    <Text>
                      {(borradores[item.id]?.modo ?? "ARCHIVO") === modo ? "● " : "○ "}
                      {modo === "ARCHIVO"
                        ? "Adjuntar archivo"
                        : "Escribir respuesta"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {borradores[item.id]?.modo !== "TEXTO" && <View style={{ gap: 8 }}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${archivos[item.id] ? "Cambiar archivo" : "Cargar archivo"}: ${item.titulo}`}
                  disabled={!datosVigentes || entregandoId !== null} onPress={() => void elegirArchivo(item)}
                  style={[base.botonAccesible, { paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: colores.enlace, backgroundColor: colores.suave }]}>
                  <Text style={{color: colores.enlace, fontWeight: "700"}}>{archivos[item.id] ? "Cambiar archivo" : "Cargar archivo"}</Text>
                </TouchableOpacity>
                <Text accessibilityLiveRegion="polite" style={base.secundario}>{archivos[item.id] ? "Archivo seleccionado: "+archivos[item.id].name : "Elige un archivo de hasta 100 MB."}</Text>
              </View>}
              {borradores[item.id]?.modo === "TEXTO" && (
                <>
                  <TextInput
                    accessibilityLabel={`Respuesta escrita: ${item.titulo}`}
                    placeholder="Escribe tu respuesta"
                    placeholderTextColor={colores.gris}
                    multiline
                    maxLength={3000}
                    style={estilos.comentario}
                    editable={
                      entregandoId === null
                    }
                    value={
                      borradores[item.id]?.respuesta ?? item.entrega?.respuestaTexto ?? ""
                    }
                    onChangeText={(texto) =>
                      editar(item.id,{respuesta:texto})
                    }
                  />
                  <Text>
                    {
                      (borradores[item.id]?.respuesta ?? item.entrega?.respuestaTexto ?? "")
                        .length
                    }
                    /3000 caracteres
                  </Text>
                </>
              )}
              <TextInput
                editable={
                  entregandoId === null
                }
                accessibilityLabel={`Comentario para el profesor: ${item.titulo}`}
                placeholder="Comentario opcional para el profesor"
                placeholderTextColor={colores.gris}
                multiline
                style={estilos.comentario}
                maxLength={500}
                value={borradores[item.id]?.comentario ?? ""}
                onChangeText={(texto) =>
                  editar(item.id,{comentario:texto})
                }
              />
              <TouchableOpacity
                style={[estilos.boton, { backgroundColor: marca.colorPrimario, opacity: envioBloqueado(item) ? 0.6 : 1 }]}
                onPress={() => solicitarEntrega(item)}
                disabled={envioBloqueado(item)}
                accessibilityRole="button"
                accessibilityState={{ disabled: envioBloqueado(item), busy: entregandoId === item.id }}
                accessibilityLabel={`${item.entrega ? "Reemplazar entrega" : borradores[item.id]?.modo === "TEXTO" ? "Enviar respuesta" : "Entregar archivo"}: ${item.titulo}`}
              >
                <Text
                  style={[
                    estilos.botonTexto,
                    { color: textoSobreFondo(marca.colorPrimario) },
                  ]}
                >
                  {entregandoId === item.id
                    ? fase
                    : item.entrega
                      ? "Reemplazar entrega"
                      : borradores[item.id]?.modo === "TEXTO"
                        ? "Enviar respuesta"
                        : "Entregar archivo"}
                </Text>
              </TouchableOpacity>
            </>}
            </>}
          </Tarjeta>
          </>;
        }}
      />
    </View>
  );
}

const crearEstilos = (colores: ColoresAlumno) => StyleSheet.create({
  comentario: {
    borderWidth: 1,
    borderColor: colores.linea,
    borderRadius: 10,
    padding: 12,
    minHeight: 48,
    marginVertical: 8,
    color: colores.tinta,
    textAlignVertical: "top",
  },
  grupo: { fontSize: tipografia.subtitulo, fontWeight: "700", color: colores.tinta, marginTop: 8, marginBottom: 12 },
  apartado: { fontWeight: "700", color: colores.tinta, marginTop: 8 },
  alternar: { paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: colores.linea },
  boton: {
    borderRadius: 8,
    alignSelf: "flex-start",
    backgroundColor: colores.pizarra,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  botonTexto: { color: "#fff", fontSize: tipografia.secundaria },
});
