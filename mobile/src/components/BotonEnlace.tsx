import { TouchableOpacity } from "react-native";
import { useTemaAlumno } from "../tema-alumno";
import { Text } from "./Texto";

/** Acción secundaria con apariencia de enlace y área táctil suficiente. */
export function BotonEnlace({ titulo, etiqueta = titulo, onPress, deshabilitado = false, ocupado = false, rol = "button", centrado = false, peligro = false }: {
  titulo: string;
  etiqueta?: string;
  onPress?: () => void;
  deshabilitado?: boolean;
  ocupado?: boolean;
  rol?: "button" | "link";
  centrado?: boolean;
  peligro?: boolean;
}) {
  const { colores } = useTemaAlumno();
  const color = deshabilitado ? colores.gris : peligro ? colores.peligro : colores.enlace;
  return (
    <TouchableOpacity accessibilityRole={rol} accessibilityLabel={etiqueta} accessibilityState={{ disabled: deshabilitado, busy: ocupado }}
      disabled={deshabilitado} onPress={onPress}
      style={{ minHeight: 44, justifyContent: "center", alignSelf: centrado ? "center" : "flex-start" }}>
      <Text style={{ color, fontWeight: "600", textAlign: centrado ? "center" : "left" }}>{titulo}</Text>
    </TouchableOpacity>
  );
}
