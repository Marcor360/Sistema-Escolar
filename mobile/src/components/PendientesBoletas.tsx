import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import { TouchableOpacity } from "react-native";
import { api, mensajeDeError } from "../api/client";
import { ErrorCarga, Tarjeta, useBase } from "../screens/comunes";
import { useMarca } from "../marca";
import { textoSobreFondo } from "../theme";
import type { PortalAlumnoParamList } from "../utils/enlaces-portal-alumno";
import { Text } from "./Texto";

/** Solo aparece cuando hay boletas por responder o cuando no se pudieron consultar. */
export function PendientesBoletas() {
  const base = useBase();
  const navegacion = useNavigation<NavigationProp<PortalAlumnoParamList>>();
  const { marca } = useMarca();
  const turno = useRef(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const cargar = useCallback(() => {
    const id = ++turno.current;
    setError("");
    api.get<{ total: number }>("/boletas/mis-pendientes")
      .then((r) => { if (id === turno.current) setTotal(Number.isInteger(r.data.total) ? r.data.total : 0); })
      .catch((e) => { if (id === turno.current) setError(mensajeDeError(e)); });
  }, []);
  useFocusEffect(useCallback(() => {
    cargar();
    return () => { turno.current++; };
  }, [cargar]));

  if (error) return <ErrorCarga mensaje={`No se pudieron consultar tus boletas. ${error}`} reintentar={cargar} />;
  if (total === 0) return null;
  return (
    <Tarjeta>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Boletas por revisar</Text>
      <Text>{`Tienes ${total} ${total === 1 ? "boleta pendiente" : "boletas pendientes"} de aceptación.`}</Text>
      <Text style={base.secundario}>Revisa las calificaciones y responde con tu nombre o el de tu tutor.</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => navegacion.navigate("Calificaciones")}
        style={[base.botonAccesible, { backgroundColor: marca.colorPrimario, paddingHorizontal: 16, borderRadius: 10 }]}>
        <Text style={{ color: textoSobreFondo(marca.colorPrimario), fontWeight: "700" }}>Revisar mis boletas</Text>
      </TouchableOpacity>
    </Tarjeta>
  );
}
