import { useBase } from "../screens/comunes";
import { Text } from "./Texto";

export function UltimaActualizacion({ fecha }: { fecha: string | null }) {
  const base = useBase();
  return fecha ? <Text accessibilityRole="text" style={[base.secundario, { marginBottom: 12 }]}>Actualizado: {fecha}</Text> : null;
}
