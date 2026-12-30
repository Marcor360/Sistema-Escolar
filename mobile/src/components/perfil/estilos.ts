import { StyleSheet } from "react-native";
import { useEstilosAlumno, type ColoresAlumno } from "../../tema-alumno";
import { espacio, radio, tipografia } from "../../theme";

const crearEstilos = (colores: ColoresAlumno) => StyleSheet.create({
  etiqueta: { fontSize: 12, color: colores.gris, marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: colores.linea,
    backgroundColor: colores.superficie,
    minHeight: 48,
    paddingHorizontal: espacio.md,
    paddingVertical: espacio.md,
    color: colores.tinta,
    borderRadius: radio.sm,
  },
  botonPrimario: {
    marginTop: 12,
    alignSelf: "flex-start",
    backgroundColor: colores.pizarra,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: espacio.lg,
    paddingVertical: espacio.md,
    borderRadius: radio.sm,
  },
  botonPrimarioTexto: { color: colores.sobrePrimario, fontSize: tipografia.cuerpo, fontWeight: "700" },
});

export const useEstilosPerfil = () => useEstilosAlumno(crearEstilos);
