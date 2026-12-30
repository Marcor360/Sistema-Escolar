import { useEffect, useState } from "react";
import { ActivityIndicator, TouchableOpacity, View } from "react-native";
import { api, mensajeDeError } from "../api/client";
import { ErrorCarga, Sello, useBase } from "../screens/comunes";
import { useTemaAlumno } from "../tema-alumno";
import { etiquetaAlumno } from "../utils/etiquetas-alumno";
import { fechaEscolar } from "../utils/fecha-evento";
import { hoyEscolar, limitesMes, mesContiguo, nombreMes } from "../utils/calendario-escolar";
import { IconoAlumno } from "./IconoAlumno";
import { Text } from "./Texto";

interface Registro { id: number; fecha: string; estado: string; materia: string; grupo: string }
const POR_PAGINA = 100;
const ESTADOS = [
  { valor: "PRESENTE", plural: "Asistencias" },
  { valor: "FALTA", plural: "Faltas" },
  { valor: "RETARDO", plural: "Retardos" },
  { valor: "JUSTIFICADA", plural: "Justificadas" },
];
const tonoEstado = (estado: string) => estado === "PRESENTE" ? "ok" : estado === "FALTA" ? "mal" : "aviso";

export function AsistenciasAlumno() {
  const base = useBase();
  const { colores } = useTemaAlumno();
  const [mes, setMes] = useState(() => hoyEscolar().slice(0, 7));
  const [registros, setRegistros] = useState<Registro[] | null>(null);
  const [hayMas, setHayMas] = useState(false);
  const [error, setError] = useState("");
  const [consulta, setConsulta] = useState(0);
  useEffect(() => {
    let vigente = true;
    setRegistros(null);
    setError("");
    // El mes completo se reúne antes de contar, para no mostrar totales parciales.
    const consultar = async () => {
      const reunidos: Registro[] = [];
      for (let pagina = 1; ; pagina++) {
        const { data } = await api.get<{ datos: Registro[] }>("/asistencias", { params: { ...limitesMes(mes, hoyEscolar()), pagina } });
        reunidos.push(...data.datos);
        if (!vigente || data.datos.length < POR_PAGINA || pagina === 10) return { reunidos, incompletos: data.datos.length === POR_PAGINA };
      }
    };
    consultar()
      .then(({ reunidos, incompletos }) => {
        if (!vigente) return;
        setRegistros(reunidos);
        setHayMas(incompletos);
      })
      .catch((e) => { if (vigente) setError(mensajeDeError(e)); });
    return () => { vigente = false; };
  }, [mes, consulta]);

  const esMesActual = mes === hoyEscolar().slice(0, 7);
  const cambiarMes = (titulo: string, meses: number, deshabilitado = false) => (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={titulo} accessibilityState={{ disabled: deshabilitado }}
      disabled={deshabilitado} onPress={() => setMes(mesContiguo(mes, meses))}
      style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colores.linea, borderRadius: 8, opacity: deshabilitado ? 0.4 : 1 }}>
      <IconoAlumno nombre="chevron" tamano={16} invertido={meses < 0} />
    </TouchableOpacity>
  );
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Mis asistencias</Text>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        {cambiarMes("Mes anterior", -1)}
        <Text accessibilityLiveRegion="polite" style={{ fontWeight: "700", color: colores.tinta }}>{nombreMes(mes)}</Text>
        {cambiarMes("Mes siguiente", 1, esMesActual)}
      </View>
      {error !== "" && <ErrorCarga mensaje={error} reintentar={() => setConsulta((v) => v + 1)} />}
      {!registros && !error && <ActivityIndicator accessibilityLabel="Cargando asistencias" />}
      {registros?.length === 0 && <Text style={base.secundario}>No hay asistencias registradas en este mes.</Text>}
      {!!registros?.length && <>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {ESTADOS.map(({ valor, plural }) => (
            <View key={valor} style={{ flexGrow: 1, flexBasis: "45%", padding: 12, borderRadius: 8, backgroundColor: colores.suave }}>
              <Text style={{ fontSize: 20, fontWeight: "700", color: colores.tinta }}>{registros.filter((r) => r.estado === valor).length}</Text>
              <Text style={base.secundario}>{plural}</Text>
            </View>
          ))}
        </View>
        {hayMas && <Text style={base.secundario}>Se muestran los registros más recientes del mes.</Text>}
        {registros.map((r) => (
          <View key={r.id} style={{ borderTopWidth: 1, borderColor: colores.linea, paddingTop: 12 }}>
            <Text style={{ fontWeight: "600", color: colores.tinta }}>{r.materia}</Text>
            <Text style={base.secundario}>{fechaEscolar(r.fecha)} · Grupo {r.grupo}</Text>
            <Sello texto={etiquetaAlumno(r.estado)} tono={tonoEstado(r.estado)} />
          </View>
        ))}
      </>}
      <Text style={base.secundario}>Si ves un error, pide a tu maestro que lo revise.</Text>
    </View>
  );
}
