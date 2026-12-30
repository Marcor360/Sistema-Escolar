import { useEffect, useRef, useState } from "react";
import { Alert, TextInput, TouchableOpacity, View } from "react-native";
import * as Crypto from "expo-crypto";
import { AsistenciasAlumno } from "./AsistenciasAlumno";
import { FilaOpciones } from "./FilaOpciones";
import { PendientesAlumno } from "./PendientesAlumno";
import { Text } from "./Texto";
import { api, mensajeDeError } from "../api/client";
import { useTemaAlumno } from "../tema-alumno";
import { useBase } from "../screens/comunes";
import type { VistaSeguimientoAlumno } from "../recorrido-alumno";
import { fechaHoraEscolar } from "../utils/fecha-evento";
type Tramite = {
  id: number;
  tipo: string;
  detalle: string;
  estado: string;
  revision: number;
};
const VISTAS = [
  { valor: "tramites", titulo: "Trámites" },
  { valor: "asistencias", titulo: "Mis asistencias" },
  { valor: "pendientes", titulo: "Mis pendientes" },
  { valor: "preferencias", titulo: "Preferencias de avisos" },
  { valor: "sesiones", titulo: "Sesiones abiertas" },
] as const;
const TIPOS_SOLICITUD = [
  { valor: "CONSTANCIA", titulo: "Constancia" },
  { valor: "CORRECCION", titulo: "Corrección" },
  { valor: "DOCUMENTO", titulo: "Documento" },
];
const TITULOS_TRAMITE: Record<string, string> = {
  ...Object.fromEntries(TIPOS_SOLICITUD.map(t => [t.valor, t.titulo])),
  ELIMINACION_CUENTA: "Eliminación de cuenta", // Se solicita desde Perfil → Seguridad.
};
const ESTADOS_TRAMITE: Record<string, string> = {
  SOLICITADO: "Solicitado", EN_REVISION: "En revisión", RESUELTO: "Resuelto", RECHAZADO: "Rechazado", CANCELADO: "Cancelado",
};
const categorias: Record<string, string> = { GENERAL: 'General', ACADEMICA: 'Académica', FINANCIERA: 'Financiera' };
type Preferencia = { tipo: string; push: boolean; correo: boolean };
type Sesion = {
  dispositivo?:string;
  id: string;
  portal: string;
  actual: boolean;
  ultimaActividadEn: string;
};
export function SeguimientoAlumno({ vistaInicial, cambiarVista }: { vistaInicial: VistaSeguimientoAlumno; cambiarVista?: (vista: VistaSeguimientoAlumno) => void }) {
  const base = useBase();
  const [vista, setVista] = useState(vistaInicial),
    [revision, setRevision] = useState(0);
  const [tramites, setTramites] = useState<Tramite[] | null>(null),
    [preferencias, setPreferencias] = useState<Preferencia[]>([]),
    [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [detalle, setDetalle] = useState(""),
    [tipo, setTipo] = useState("CONSTANCIA"),
    [error, setError] = useState(""),
    [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false),
    [cargando, setCargando] = useState(false),
    [historial, setHistorial] = useState<{ folio: number; pasos: { estado: string; mensaje: string }[] } | null>(null);
  const clave = useRef(Crypto.randomUUID());
  const vigente = useRef(true);
  useEffect(() => { vigente.current=true; return () => {vigente.current=false;}; }, []);
  useEffect(() => {
    // Pendientes y asistencias consultan sus propios datos.
    if (vista === "pendientes" || vista === "asistencias") return;
    let activa = true;
    setCargando(true);
    setError("");
    setHistorial(null);
    const publicar = <T,>(guardar: (datos: T) => void) => ({ data }: { data: T }) => { if (activa) guardar(data); };
    const carga = vista === "tramites" ? api.get("/seguimiento/tramites").then(publicar(setTramites))
      : vista === "preferencias" ? api.get("/seguimiento/preferencias").then(publicar(setPreferencias))
        : api.get("/seguimiento/sesiones").then(publicar(setSesiones));
    void carga
      .catch((e) => { if (activa) setError(mensajeDeError(e)); })
      .finally(() => { if (activa) setCargando(false); });
    return () => { activa = false; };
  }, [vista, revision]);
  const alternarHistorial = async (folio: number) => {
    if (historial?.folio === folio) { setHistorial(null); return; }
    try {
      const { data } = await api.get(`/seguimiento/tramites/${folio}/historial`);
      if (vigente.current) setHistorial({ folio, pasos: data });
    } catch (e) {
      if (vigente.current) setError(mensajeDeError(e));
    }
  };
  const ejecutar = async (accion: () => Promise<unknown>, confirmacion: string) => {
    if (ocupado) return;
    setOcupado(true);
    setError("");
    setMensaje("");
    try {
      await accion();
      if (vigente.current) {
        setMensaje(confirmacion);
        setRevision((r) => r + 1);
      }
    } catch (e) {
      if (vigente.current) setError(mensajeDeError(e));
    } finally {
      if (vigente.current) setOcupado(false);
    }
  };
  const { colores } = useTemaAlumno();
  const campo = { minHeight: 46, color: colores.tinta, backgroundColor: colores.papel, borderColor: colores.linea,
    borderWidth: 1, borderRadius: 8, padding: 12 } as const;
  const boton = (titulo: string, accion: () => void, { deshabilitado = false, primario = false, etiqueta = titulo } = {}) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: deshabilitado }}
      style={[base.botonAccesible, { paddingHorizontal: 14, borderWidth: 1, borderRadius: 9,
        borderColor: colores.linea,
        backgroundColor: primario ? colores.pizarra : colores.superficie,
        opacity: deshabilitado ? 0.64 : 1 }]}
      disabled={deshabilitado}
      onPress={accion}
    >
      <Text style={{ color: primario ? colores.sobrePrimario : colores.tinta, fontWeight: primario ? "700" : "500" }}>{titulo}</Text>
    </TouchableOpacity>
  );
  return (
    <View style={{ gap: 16 }}>
      <FilaOpciones etiqueta="Secciones de la ventanilla" opciones={VISTAS} valor={vista} deshabilitado={ocupado}
        cambiar={v => { setVista(v); setMensaje(""); setError(""); cambiarVista?.(v); }} />
      {vista === "pendientes" ? <PendientesAlumno /> : <View style={[base.tarjeta, { gap: 12 }]}>
      {vista === "asistencias" && <AsistenciasAlumno />}
      {cargando && <Text style={base.secundario}>Consultando…</Text>}
      {!!error && <>
        <Text accessibilityRole="alert" style={base.errorTexto}>{error}</Text>
        {boton("Reintentar", () => setRevision((r) => r + 1), { deshabilitado: ocupado || cargando })}
      </>}
      {!!mensaje && <Text accessibilityLiveRegion="polite" style={{ color: colores.exito, fontWeight: "600" }}>{mensaje}</Text>}
      {vista === "tramites" && (
        <>
          <Text accessibilityRole="header" style={base.tituloTarjeta}>Solicitar un trámite</Text>
          <FilaOpciones etiqueta="Tipo de trámite" opciones={TIPOS_SOLICITUD} valor={tipo} cambiar={setTipo} deshabilitado={ocupado} />
          <TextInput
            accessibilityLabel="Detalle de la solicitud"
            placeholder="Describe lo que necesitas"
            placeholderTextColor={colores.gris}
            style={[campo, { minHeight: 102, textAlignVertical: "top" }]}
            multiline
            maxLength={600}
            editable={!ocupado}
            value={detalle}
            onChangeText={setDetalle}
          />
          {boton(
            "Enviar solicitud",
            () =>
              void ejecutar(async () => {
                await api.post("/seguimiento/tramites", {
                  clave: clave.current,
                  tipo,
                  detalle,
                });
                clave.current = Crypto.randomUUID();
                if (vigente.current) setDetalle("");
              }, "Solicitud enviada. Aquí puedes ver su avance."),
            { deshabilitado: ocupado || detalle.trim().length < 5, primario: true },
          )}
          <Text accessibilityRole="header" style={[base.tituloTarjeta, { marginTop: 12 }]}>Mis solicitudes</Text>
          {tramites?.length === 0 && <Text style={base.secundario}>Aún no has enviado solicitudes.</Text>}
          {tramites?.map((t) => (
            <View key={t.id} style={{ borderTopWidth: 1, borderColor: colores.linea, gap: 8, paddingTop: 12 }}>
              <Text style={base.tituloTarjeta}>
                {TITULOS_TRAMITE[t.tipo] ?? t.tipo}
              </Text>
              <Text style={base.secundario}>Folio #{t.id} · {ESTADOS_TRAMITE[t.estado] ?? t.estado}</Text>
              <Text>{t.detalle}</Text>
              {boton(historial?.folio === t.id ? "Ocultar avance" : "Ver avance", () => void alternarHistorial(t.id), { etiqueta: `Ver avance del folio ${t.id}` })}
              {historial?.folio === t.id && historial.pasos.map((h, i) => (
                <Text key={i}>{ESTADOS_TRAMITE[h.estado] ?? h.estado}: {h.mensaje}</Text>
              ))}
              {t.estado === "SOLICITADO" &&
                boton(
                  "Cancelar solicitud",
                  () =>
                    Alert.alert(
                      "Cancelar solicitud",
                      "¿Cancelar el folio #" + t.id + "?",
                      [
                        { text: "Conservar", style: "cancel" },
                        {
                          text: "Cancelar solicitud",
                          onPress: () =>
                            void ejecutar(() =>
                              api.patch("/seguimiento/tramites/" + t.id, {
                                revision: t.revision,
                                estado: "CANCELADO",
                                mensaje: "Cancelado por el alumno",
                              }), "Solicitud cancelada",
                            ),
                        },
                      ],
                    ),
                  { deshabilitado: ocupado, etiqueta: `Cancelar solicitud ${t.id}` },
                )}
            </View>
          ))}
        </>
      )}
      {vista === "preferencias" && (
        <>
          <Text>
            Elige cómo quieres enterarte de cada tipo de aviso. Todos quedan también en Inicio. Los avisos de seguridad siempre se envían.
          </Text>
          {preferencias.map((p) => (
            <View key={p.tipo} style={{ gap: 10, borderTopWidth: 1, borderColor: colores.linea, paddingTop: 12 }}>
              <Text style={base.tituloTarjeta}>{categorias[p.tipo] ?? p.tipo}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {(["push", "correo"] as const).map(c => {
                  const canal = c === "push" ? "Dispositivo" : "Correo opcional";
                  return <TouchableOpacity key={c} accessibilityRole="switch" aria-checked={p[c]}
                    accessibilityLabel={`${canal} · ${categorias[p.tipo] ?? p.tipo}`}
                    accessibilityState={{ checked: p[c], disabled: ocupado }} disabled={ocupado}
                    style={[base.botonAccesible, { paddingHorizontal: 14, borderWidth: 1, borderRadius: 9,
                      borderColor: p[c] ? colores.enlace : colores.linea, backgroundColor: p[c] ? colores.suave : colores.superficie }]}
                    onPress={() => setPreferencias(ps => ps.map(x => x.tipo === p.tipo ? {...x, [c]: !x[c]} : x))}>
                    <Text>{canal}: {p[c] ? "Activado" : "Desactivado"}</Text>
                  </TouchableOpacity>;
                })}
              </View>
            </View>
          ))}
          {boton(
            "Guardar preferencias",
            () =>
              void ejecutar(() =>
                api.patch("/seguimiento/preferencias", { preferencias }), "Preferencias guardadas",
              ),
            { deshabilitado: ocupado || !preferencias.length, primario: true },
          )}
        </>
      )}
      {vista === "sesiones" &&
        sesiones.map((s) => (
          <View key={s.id} style={{ gap: 8 }}>
            <Text style={base.tituloTarjeta}>{s.dispositivo ?? "Dispositivo no identificado"}</Text>
            <Text style={base.secundario}>
              {s.portal === "MOVIL" ? "Aplicación" : "Navegador"} · {s.actual ? "Esta sesión"
                : s.ultimaActividadEn ? `Última actividad: ${fechaHoraEscolar(s.ultimaActividadEn)}` : "Sin actividad"}
            </Text>
            {!s.actual &&
              boton(
                "Cerrar esta sesión",
                () =>
                  Alert.alert("Cerrar sesión", `¿Cerrar la sesión de ${s.dispositivo ?? "ese dispositivo"}?`, [
                    { text: "Conservar", style: "cancel" },
                    {
                      text: "Cerrar sesión",
                      onPress: () =>
                        void ejecutar(() =>
                          api.delete("/seguimiento/sesiones/" + s.id), "Sesión cerrada",
                        ),
                    },
                  ]),
                { deshabilitado: ocupado },
              )}
          </View>
        ))}
      </View>}
    </View>
  );
}
