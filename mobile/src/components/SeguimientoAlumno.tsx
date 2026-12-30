import { useEffect, useRef, useState } from "react";
import { Alert, TextInput, TouchableOpacity, View } from "react-native";
import * as Crypto from "expo-crypto";
import { FilaOpciones } from "./FilaOpciones";
import { Text } from "./Texto";
import { api, mensajeDeError } from "../api/client";
import { useTemaAlumno } from "../tema-alumno";
import { useBase } from "../screens/comunes";
import type { VistaSeguimientoAlumno } from "../recorrido-alumno";
type Registro = {
  id: number;
  fecha: string;
  estado: string;
  materia: string;
  grupo: string;
};
type Tramite = {
  id: number;
  tipo: string;
  detalle: string;
  estado: string;
  revision: number;
};
const VISTAS = [
  { valor: "pendientes", titulo: "Mis pendientes" },
  { valor: "asistencias", titulo: "Mis asistencias" },
  { valor: "tramites", titulo: "Trámites" },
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
const hoy = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(
    new Date(),
  );
export function SeguimientoAlumno({ abiertoInicial = false, vistaInicial = 'pendientes', cambiarVista }: { abiertoInicial?: boolean; vistaInicial?: string; cambiarVista?: (vista: VistaSeguimientoAlumno) => void } = {}) {
  const base = useBase();
  const [abierto, setAbierto] = useState(abiertoInicial);
  return (
    <View>
      {!abiertoInicial && <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
        style={base.botonAccesible}
        onPress={() => setAbierto((a) => !a)}
      >
        <Text>
          {abierto
            ? "Cerrar seguimiento"
            : "Mis asistencias, trámites y pendientes"}
        </Text>
      </TouchableOpacity>}
      {abierto && <Contenido vistaInicial={vistaInicial} cambiarVista={cambiarVista} />}
    </View>
  );
}
function Contenido({ vistaInicial, cambiarVista }: { vistaInicial: string; cambiarVista?: (vista: VistaSeguimientoAlumno) => void }) {
  const base = useBase();
  const [vista, setVista] = useState(vistaInicial),
    [revision, setRevision] = useState(0),
    [pagina, setPagina] = useState(1),
    [desde, setDesde] = useState(hoy().slice(0, 7) + "-01"),
    [hasta, setHasta] = useState(hoy());
  const [asistencias, setAsistencias] = useState<Registro[]>([]),
    [tramites, setTramites] = useState<Tramite[]>([]),
    [preferencias, setPreferencias] = useState<Preferencia[]>([]),
    [sesiones, setSesiones] = useState<Sesion[]>([]),
    [pendientes, setPendientes] = useState<
      { titulo: string; cantidad: number }[]
    >([]);
  const [detalle, setDetalle] = useState(""),
    [tipo, setTipo] = useState("CONSTANCIA"),
    [error, setError] = useState(""),
    [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false),
    [cargando, setCargando] = useState(false),
    [historial, setHistorial] = useState<{ estado: string; mensaje: string }[]>(
      [],
    );
  const clave = useRef(Crypto.randomUUID());
  const vigente = useRef(true);
  useEffect(() => { vigente.current=true; return () => {vigente.current=false;}; }, []);
  useEffect(() => {
    let activa = true;
    setCargando(true);
    setError("");
    setHistorial([]);
    const carga =
      vista === "asistencias"
        ? api
            .get("/asistencias", { params: { desde, hasta, pagina } })
            .then((r) => {
              if (activa) setAsistencias(r.data.datos);
            })
        : vista === "tramites"
          ? api.get("/seguimiento/tramites").then((r) => {
              if (activa) setTramites(r.data);
            })
          : vista === "preferencias"
            ? api.get("/seguimiento/preferencias").then((r) => {
                if (activa) setPreferencias(r.data);
              })
            : vista === "sesiones"
              ? api.get("/seguimiento/sesiones").then((r) => {
                  if (activa) setSesiones(r.data);
                })
              : api.get("/seguimiento/pendientes").then((r) => {
                  if (activa) setPendientes(r.data);
                });
    void carga
      .catch((e) => {
        if (activa) setError(mensajeDeError(e));
      })
      .finally(() => {
        if (activa) setCargando(false);
      });
    return () => {
      activa = false;
    };
  }, [vista, revision, desde, hasta, pagina]);
  const ejecutar = async (accion: () => Promise<unknown>) => {
    if (ocupado) return;
    setOcupado(true);
    setError("");
    setMensaje("");
    try {
      await accion();
      if (vigente.current) {
        setMensaje("Operación guardada");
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
  const boton = (titulo: string, accion: () => void, deshabilitado = false, primario = false) => (
    <TouchableOpacity
      accessibilityRole="button"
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
    <View style={[base.tarjeta, { gap: 12 }]}>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Mi seguimiento escolar</Text>
      <FilaOpciones etiqueta="Secciones de seguimiento" opciones={VISTAS} valor={vista as VistaSeguimientoAlumno} deshabilitado={ocupado}
        cambiar={v => { setVista(v); cambiarVista?.(v); }} />
      {cargando && <Text accessibilityRole="alert">Consultando…</Text>}
      {!!error && <Text accessibilityRole="alert">{error}</Text>}
      {!!mensaje && <Text>{mensaje}</Text>}
      {boton(
        "Actualizar / reintentar",
        () => setRevision((r) => r + 1),
        ocupado || cargando,
      )}
      {vista === "pendientes" &&
        pendientes.map((p) => (
          <Text key={p.titulo}>
            {p.titulo}: {p.cantidad}
          </Text>
        ))}
      {vista === "asistencias" && (
        <>
          <Text>
            Solo se muestran tus registros. No modifican tus calificaciones.
          </Text>
          <Text>Desde (AAAA-MM-DD)</Text>
          <TextInput
            accessibilityLabel="Desde"
            style={campo}
            value={desde}
            onChangeText={(v) => {
              setDesde(v);
              setPagina(1);
            }}
          />
          <Text>Hasta (AAAA-MM-DD)</Text>
          <TextInput
            accessibilityLabel="Hasta"
            style={campo}
            value={hasta}
            onChangeText={(v) => {
              setHasta(v);
              setPagina(1);
            }}
          />
          {asistencias.map((a) => (
            <Text key={a.id}>
              {a.fecha} · {a.grupo} · {a.materia}: {a.estado}
            </Text>
          ))}
          {!cargando && !asistencias.length && (
            <Text>No hay registros en este intervalo.</Text>
          )}
          {boton(
            "Página anterior",
            () => setPagina((p) => p - 1),
            pagina === 1,
          )}
          <Text>Página {pagina}</Text>
          {boton(
            "Página siguiente",
            () => setPagina((p) => p + 1),
            asistencias.length < 100,
          )}
        </>
      )}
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
              }),
            ocupado || detalle.trim().length < 5,
            true,
          )}
          {tramites.map((t) => (
            <View key={t.id} style={{ borderTopWidth: 1, borderColor: colores.linea, gap: 8, paddingTop: 12 }}>
              <Text style={base.tituloTarjeta}>
                Folio #{t.id} · {TITULOS_TRAMITE[t.tipo] ?? t.tipo} · {ESTADOS_TRAMITE[t.estado] ?? t.estado}
              </Text>
              <Text>{t.detalle}</Text>
              {boton("Consultar seguimiento del folio " + t.id, () => {
                void api
                  .get("/seguimiento/tramites/" + t.id + "/historial")
                  .then((r) => {
                    if (vigente.current) setHistorial(r.data);
                  })
                  .catch((e) => {
                    if (vigente.current) setError(mensajeDeError(e));
                  });
              })}
              {t.estado === "SOLICITADO" &&
                boton(
                  "Cancelar solicitud " + t.id,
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
                              }),
                            ),
                        },
                      ],
                    ),
                  ocupado,
                )}
            </View>
          ))}
          {historial.map((h, i) => (
            <Text key={i}>
              {ESTADOS_TRAMITE[h.estado] ?? h.estado}: {h.mensaje}
            </Text>
          ))}
        </>
      )}
      {vista === "preferencias" && (
        <>
          <Text>
            Los avisos permanecen en tu bandeja. Los avisos de seguridad incluyen accesos desde dispositivos nuevos y cambios de contraseña.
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
                api.patch("/seguimiento/preferencias", { preferencias }),
              ),
            ocupado || !preferencias.length,
          )}
        </>
      )}
      {vista === "sesiones" &&
        sesiones.map((s) => (
          <View key={s.id}>
            <Text>
              {s.dispositivo??'Dispositivo no identificado'} · {s.portal} · Última actividad:{" "}
              {s.ultimaActividadEn
                ? new Date(s.ultimaActividadEn).toLocaleString("es-MX")
                : "Sin actividad"}{" "}
              {s.actual ? "· Esta sesión" : ""}
            </Text>
            {!s.actual &&
              boton(
                "Cerrar sesión remota",
                () =>
                  Alert.alert("Cerrar sesión remota", "¿Revocar esta sesión?", [
                    { text: "Conservar", style: "cancel" },
                    {
                      text: "Cerrar sesión",
                      onPress: () =>
                        void ejecutar(() =>
                          api.delete("/seguimiento/sesiones/" + s.id),
                        ),
                    },
                  ]),
                ocupado,
              )}
          </View>
        ))}
    </View>
  );
}
