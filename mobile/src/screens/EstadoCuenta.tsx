import { useTemaAlumno, useEstilosAlumno, type ColoresAlumno } from "../tema-alumno";
import { useDisenoAlumno } from "../use-diseno-alumno";
import { useSesion } from "../sesion";
import { crearControlLectura } from "../api/lectura-vigente";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { Text } from "../components/Texto";
import { UltimaActualizacion } from "../components/UltimaActualizacion";
import { etiquetaAlumno } from "../utils/etiquetas-alumno";
import { fechaEscolar, fechaHoraEscolar } from "../utils/fecha-evento";
import { useFocusEffect } from "@react-navigation/native";
import { api, mensajeDeError } from "../api/client";
import { radio, espacio, tipografia, textoSobreFondo } from "../theme";
import { pesos } from "../formato";
import { useMarca } from "../marca";
import {
  BannerAlumno,
  useBase,
  ErrorCarga,
  Sello,
  Tarjeta,
  Vacio,
} from "./comunes";

interface CargoDetalle {
  id: number;
  descripcion: string;
  fechaVencimiento: string | null;
  estatus: string;
  total: number;
  pagado: number;
  saldo: number;
}
interface Estado {
  saldoTotal: number;
  cargos: CargoDetalle[];
  pagos: {
    id: number;
    monto: number;
    metodo: string;
    fechaPago: string;
    estatus: string;
    aplicado: boolean;
  }[];
}

export default function EstadoCuentaScreen() {
  const base = useBase();
  const { colores } = useTemaAlumno();
  const estilos = useEstilosAlumno(crearEstilos);
  const diseno = useDisenoAlumno();
  const { sesion } = useSesion();
  const usuarioActual = sesion?.sub ?? null;
  const identidad = useRef({ usuario: usuarioActual });
  if (identidad.current.usuario !== usuarioActual) identidad.current = { usuario: usuarioActual };
  const pagoEnCurso = useRef<typeof identidad.current | null>(null);
  const { marca } = useMarca();
  const [estadoPorUsuario, setEstadoPorUsuario] = useState<{ usuario: number; datos: Estado } | null>(null);
  const estado = estadoPorUsuario?.usuario === usuarioActual ? estadoPorUsuario.datos : null;
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [ultimaActualizacion, setUltimaActualizacion] = useState<string | null>(
    null,
  );
  const [pagando, setPagando] = useState(false);
  const [datosVigentes, setDatosVigentes] = useState(false);
  const [fechaConsulta, setFechaConsulta] = useState(0);
  useEffect(() => {
    if (!datosVigentes || !fechaConsulta) return;
    const timer = setTimeout(() => setDatosVigentes(false), Math.max(0, fechaConsulta + 5 * 60000 - Date.now()));
    return () => clearTimeout(timer);
  }, [datosVigentes, fechaConsulta]);

  const activa = useRef(true);
  useEffect(() => {
    activa.current = true;
    return () => {
      activa.current = false;
    };
  }, []);

  const lectura = useRef(crearControlLectura());
  useEffect(() => {
    lectura.current.invalidar();
    setEstadoPorUsuario(null);
    setDatosVigentes(false);
    setUltimaActualizacion(null);
    setFechaConsulta(0);
    setError("");
    pagoEnCurso.current = null;
    setPagando(false);
    setCargando(false);
  }, [usuarioActual]);
  const cargar = useCallback(() => {
    if (usuarioActual === null) return;
    setError("");
    setDatosVigentes(false);
    setCargando(true);
    void lectura.current.cargar(
      () => api.get<Estado>("/finanzas/me/estado-cuenta"),
      (r) => {
        setEstadoPorUsuario({ usuario: usuarioActual, datos: r.data });
        setFechaConsulta(Date.now());
        setDatosVigentes(true);
        setUltimaActualizacion(fechaHoraEscolar(new Date().toISOString()));
      },
      (fallo) => {
        setDatosVigentes(false);
        setError(mensajeDeError(fallo));
      },
      () => setCargando(false),
    );
  }, [usuarioActual]);

  useFocusEffect(
    useCallback(() => {
      cargar();
      return () => lectura.current.invalidar();
    }, [cargar]),
  );

  const pagarEnLinea = async (cargo: CargoDetalle) => {
    const sesionPago = identidad.current;
    const vigente = () => activa.current && identidad.current === sesionPago;
    if (!vigente() || sesionPago.usuario !== usuarioActual || pagoEnCurso.current) return;
    if (!datosVigentes || !estado || usuarioActual === null) {
      Alert.alert("Actualiza tu saldo", "Necesitas conexión y un estado de cuenta actualizado antes de iniciar un pago.");
      return;
    }
    pagoEnCurso.current = sesionPago;
    setPagando(true);
    try {
      const { data: actualizado } = await api.get<Estado>("/finanzas/me/estado-cuenta");
      if (!vigente()) return;
      const cargoVigente = actualizado.cargos.find((item) => item.id === cargo.id);
      setEstadoPorUsuario({ usuario: usuarioActual, datos: actualizado });
      setFechaConsulta(Date.now());
      if (!cargoVigente || cargoVigente.saldo <= 0 || cargoVigente.saldo !== cargo.saldo) {
        setDatosVigentes(false);
        Alert.alert("El saldo cambió", "Tu estado de cuenta cambió. Actualiza y revisa el importe antes de continuar.");
        return;
      }
      const { data } = await api.post("/finanzas/ordenes", {
        cargoId: cargo.id,
      });
      if (!vigente()) return;
      if (data.estatus === "COMPLETADA") {
        Alert.alert(
          "Pago confirmado",
          "El pago ya quedó registrado. Se actualizará tu estado de cuenta.",
        );
        cargar();
      } else if (data.urlPago) {
        const destino = new URL(data.urlPago);
        if (
          destino.protocol !== "https:" ||
          destino.username ||
          destino.password
        ) {
          Alert.alert(
            "Enlace de pago no seguro",
            "No se abrirá esta dirección. Contacta a finanzas para verificar la orden.",
          );
          return;
        }
        await Linking.openURL(destino.toString());
      } else {
        Alert.alert(
          "Orden creada",
          "La pasarela no devolvió una URL de pago. Consulta a finanzas.",
        );
      }
    } catch (err) {
      if (vigente()) {
        setDatosVigentes(false);
        Alert.alert("No se pudo generar la orden", mensajeDeError(err));
      }
    } finally {
      if (pagoEnCurso.current === sesionPago) pagoEnCurso.current = null;
      if (vigente()) setPagando(false);
    }
  };

  const saldosVigentes = datosVigentes && estado !== null;
  const tono = (estatus: string) =>
    estatus === "PAGADO"
      ? "ok"
      : estatus === "VENCIDO"
        ? "mal"
        : estatus === "PARCIAL"
          ? "aviso"
          : "neutro";

  return (
    <ScrollView
      contentContainerStyle={[base.contenidoLista, diseno.contenidoScroll]}
      style={[base.pantalla, diseno.pantallaScroll]}
      refreshControl={
        <RefreshControl refreshing={cargando} onRefresh={cargar} />
      }
    >
      <BannerAlumno titulo="Mis finanzas" icono="wallet" detalle="Cargos pendientes y pagos registrados." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <Text style={base.tituloTarjeta}>Estado de cuenta</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Actualizar estado de cuenta" disabled={cargando || pagando} style={base.botonAccesible} onPress={cargar}>
          <Text style={{ color: colores.enlace, fontWeight: '600', fontSize: 13 }}>{cargando ? 'Actualizando…' : 'Actualizar estado de cuenta'}</Text>
        </TouchableOpacity>
      </View>
      {error !== "" && <ErrorCarga mensaje={error} reintentar={cargar} />}
      {!estado && cargando && (
        <ActivityIndicator accessibilityLabel="Cargando estado de cuenta" />
      )}
      <UltimaActualizacion fecha={ultimaActualizacion} />
      {estado && !datosVigentes && (
        <Text accessibilityRole="alert" style={base.errorTexto}>
          Los saldos mostrados pueden estar desactualizados. Actualiza tu estado de cuenta antes de pagar.
        </Text>
      )}
      {estado && (
        <>
          <View style={estilos.resumen}>
            <Text
              style={[
                estilos.resumenEtiqueta,
                { color: colores.gris },
              ]}
            >
              Saldo pendiente
            </Text>
            <Text
              style={[
                estilos.resumenValor,
                { color: colores.tinta },
              ]}
            >
              {pesos(estado.saldoTotal)}
            </Text>
            <Text style={base.secundario}>El saldo se actualiza cuando se confirma la aplicación de un pago.</Text>
          </View>

          <Text accessibilityRole="header" style={[base.tituloTarjeta, { marginVertical: 16 }]}>Cargos pendientes</Text>
          {estado.cargos.filter((c) => c.saldo > 0).length === 0 && (
            <Vacio mensaje="No tienes pagos pendientes." />
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
          {estado.cargos.filter((c) => c.saldo > 0).map((c) => (
            <View key={c.id} style={{ width: diseno.columnas === 1 ? "100%" : diseno.anchoAcceso }}>
            <Tarjeta>
              <Text style={base.tituloTarjeta}>{c.descripcion}</Text>
              <Text style={base.secundario}>
                {c.fechaVencimiento ? `${c.estatus === "VENCIDO" ? "Venció" : "Vence"} el ${fechaEscolar(c.fechaVencimiento)}` : "Sin fecha de vencimiento"}
              </Text>
              {c.pagado > 0 && <Text style={base.secundario}>Total {pesos(c.total)} · Pagado {pesos(c.pagado)}</Text>}
              <Text style={[base.monto, { marginTop: 4 }]}>
                Por pagar: {pesos(c.saldo)}
              </Text>
              <Sello texto={etiquetaAlumno(c.estatus)} tono={tono(c.estatus)} />
              {c.saldo > 0 && (
                <TouchableOpacity
                  disabled={pagando || !saldosVigentes}
                  accessibilityState={{ disabled: pagando || !saldosVigentes, busy: pagando }}
                  style={[estilos.boton, { backgroundColor: marca.colorPrimario }]}
                  onPress={() =>
                    Alert.alert(
                      "Confirmar pago en línea",
                      `${c.descripcion}: saldo ${pesos(c.saldo)}. Se generará una orden y se abrirá la pasarela segura.`,
                      [
                        { text: "Cancelar", style: "cancel" },
                        {
                          text: "Continuar",
                          onPress: () => {
                            void pagarEnLinea(c);
                          },
                        },
                      ],
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Pagar ${c.descripcion} en línea. Saldo ${pesos(c.saldo)}`}
                >
                  <Text
                    style={[
                      estilos.botonTexto,
                      { color: textoSobreFondo(marca.colorPrimario) },
                    ]}
                  >
                    Pagar en línea
                  </Text>
                </TouchableOpacity>
              )}
            </Tarjeta>
            </View>
          ))}
          </View>
          <Text accessibilityRole="header" style={[base.tituloTarjeta, { marginVertical: 16 }]}>Pagos registrados</Text>
          {estado.pagos.length === 0 && <Tarjeta><Text style={base.secundario}>Aún no hay pagos registrados.</Text></Tarjeta>}
          {estado.pagos.map(pago => <Tarjeta key={pago.id}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <View><Text style={base.tituloTarjeta}>{etiquetaAlumno(pago.metodo)}</Text><Text style={base.secundario}>{fechaHoraEscolar(pago.fechaPago)}</Text></View>
              <Text style={[base.monto, { fontSize: 20 }]}>{pesos(pago.monto)}</Text>
            </View>
            <Sello texto={pago.aplicado ? 'Aplicado' : etiquetaAlumno(pago.estatus)} tono={pago.aplicado ? 'ok' : 'neutro'} />
          </Tarjeta>)}
        </>
      )}
    </ScrollView>
  );
}

const crearEstilos = (colores: ColoresAlumno) => StyleSheet.create({
  resumen: {
    backgroundColor: colores.superficie,
    borderWidth: 1,
    borderColor: colores.linea,
    padding: espacio.xl,
    marginBottom: espacio.lg,
    borderRadius: radio.md,

  },
  resumenEtiqueta: {
    color: "#C8D2CD",
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  resumenValor: {
    color: "#fff",
    fontSize: 38,
    marginVertical: 12,
    fontVariant: ["tabular-nums"],
  },
  subtitulo: {
    fontSize: 13,
    color: colores.gris,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginVertical: 10,
  },
  boton: {
    marginTop: 10,
    alignSelf: "flex-start",
    backgroundColor: colores.dorado,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: espacio.lg,
    paddingVertical: espacio.md,
    borderRadius: radio.sm,
  },
  botonTexto: {
    color: colores.enlace,
    fontSize: tipografia.cuerpo,
    fontWeight: "600",
  },
});
