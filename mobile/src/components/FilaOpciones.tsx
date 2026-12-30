import { TouchableOpacity, View } from "react-native";
import { useTemaAlumno } from "../tema-alumno";
import { Text } from "./Texto";

export interface Opcion<T extends string | number> {
  valor: T;
  titulo: string;
  etiqueta?: string;
}

/** Opciones siempre a la vista: pasan a otra fila cuando no caben en el ancho disponible. */
export function FilaOpciones<T extends string | number>({ etiqueta, opciones, valor, cambiar, deshabilitado = false }: {
  etiqueta: string;
  opciones: readonly Opcion<T>[];
  valor: T;
  cambiar: (valor: T) => void;
  deshabilitado?: boolean;
}) {
  const { colores } = useTemaAlumno();
  return (
    <View role="group" accessibilityLabel={etiqueta} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {opciones.map(opcion => {
        const activa = opcion.valor === valor;
        return (
          <TouchableOpacity key={opcion.valor} accessibilityRole="button" accessibilityLabel={opcion.etiqueta ?? opcion.titulo}
            aria-pressed={activa} accessibilityState={{ selected: activa, disabled: deshabilitado }} disabled={deshabilitado}
            onPress={() => cambiar(opcion.valor)}
            style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderRadius: 22, borderWidth: 1,
              borderColor: activa ? colores.pizarra : colores.linea, backgroundColor: activa ? colores.pizarra : colores.superficie,
              opacity: deshabilitado ? 0.64 : 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: activa ? colores.sobrePrimario : colores.tinta }}>{opcion.titulo}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
