import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import { TouchableOpacity, View } from "react-native";
import { api, mensajeDeError } from "../api/client";
import { useBase } from "../screens/comunes";
import { useTemaAlumno } from "../tema-alumno";
import type { PortalAlumnoParamList } from "../utils/enlaces-portal-alumno";
import { BotonEnlace } from "./BotonEnlace";
import { IconoAlumno } from "./IconoAlumno";
import { Text } from "./Texto";

interface Pendiente { titulo: string; cantidad: number }
type Navegacion = NavigationProp<PortalAlumnoParamList>;

/** Nombre y pantalla de cada pendiente, según el título que envía la API. */
const DESTINOS: Readonly<Record<string, { titulo: string; abrir: (navegacion: Navegacion) => void }>> = {
  "Actividades sin entrega": {
    titulo: "Tareas por entregar",
    abrir: (n) => n.navigate("Materias", { screen: "MisTareas", initial: false }),
  },
  "Cargos por cubrir": { titulo: "Cargos por pagar", abrir: (n) => n.navigate("Pagos") },
  "Trámites abiertos": { titulo: "Trámites en proceso", abrir: (n) => n.navigate("Tramites", { vista: "tramites" }) },
  "Faltas registradas este mes": { titulo: "Faltas este mes", abrir: (n) => n.navigate("Tramites", { vista: "asistencias" }) },
};

export function PendientesAlumno() {
  const base = useBase();
  const { colores } = useTemaAlumno();
  const navegacion = useNavigation<Navegacion>();
  const [datos, setDatos] = useState<Pendiente[] | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const solicitud = useRef(0);
  const cargar = useCallback(() => {
    const id = ++solicitud.current;
    setCargando(true);
    setError("");
    void api.get<Pendiente[]>("/seguimiento/pendientes")
      .then((r) => { if (id === solicitud.current) setDatos(Array.isArray(r.data) ? r.data : []); })
      .catch((e) => { if (id === solicitud.current) setError(mensajeDeError(e)); })
      .finally(() => { if (id === solicitud.current) setCargando(false); });
  }, []);
  useFocusEffect(useCallback(() => {
    cargar();
    return () => { solicitud.current++; };
  }, [cargar]));

  const pendientes = datos?.filter((d) => d.cantidad > 0) ?? [];
  return (
    <View style={base.tarjeta}>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Mis pendientes</Text>
      {cargando && !datos && <Text style={base.secundario}>Consultando pendientes…</Text>}
      {!!error && <Text accessibilityRole="alert" style={base.errorTexto}>{error}</Text>}
      {!!error && pendientes.length > 0 && <Text style={base.secundario}>Los datos mostrados son de la consulta anterior.</Text>}
      {datos && !error && pendientes.length === 0 && <Text style={base.secundario}>Estás al día. No tienes pendientes.</Text>}
      {pendientes.map((d) => {
        const destino = DESTINOS[d.titulo];
        const titulo = destino?.titulo ?? d.titulo;
        return (
          <TouchableOpacity key={d.titulo} accessibilityRole="button" accessibilityLabel={`${titulo}: ${d.cantidad}`}
            disabled={!destino} onPress={() => destino?.abrir(navegacion)}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, borderTopWidth: 1, borderColor: colores.linea, paddingTop: 10 }}>
            <Text style={{ minWidth: 34, textAlign: "center", paddingVertical: 4, borderRadius: 8, fontWeight: "700", color: colores.enlace, backgroundColor: colores.suave }}>{d.cantidad}</Text>
            <Text style={{ flex: 1, fontWeight: "600", color: colores.tinta }}>{titulo}</Text>
            {destino && <IconoAlumno nombre="chevron" tamano={16} color={colores.gris} />}
          </TouchableOpacity>
        );
      })}
      <BotonEnlace titulo={cargando ? "Actualizando…" : "Actualizar"} etiqueta="Actualizar pendientes" deshabilitado={cargando} ocupado={cargando} onPress={cargar} />
    </View>
  );
}
