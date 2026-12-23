import { useState } from "react";
import { Image, View } from "react-native";
import { archivosBase } from "../api/client";
import { useMarca } from "../marca";
import { useTemaAlumno } from "../tema-alumno";
import logoIua from "../../assets/iua/logo.png";

export function LogoInstitucional({ cabecera = false }: { cabecera?: boolean }) {
  const { marca } = useMarca();
  const { colores } = useTemaAlumno();
  const [errores, setErrores] = useState<string[]>([]);
  const candidatos = [marca.logoAlumnoUrl, marca.logoUrl];
  const logo = candidatos.find(url => url && !errores.includes(url));
  const grande = marca.tamanoLogo === "GRANDE";
  if (!logo) {
    const lado = cabecera ? (grande ? 52 : 44) : (grande ? 94 : 72);
    return (
      <Image
        source={logoIua}
        accessibilityLabel="Logo de IUA Universidad"
        resizeMode="contain"
        style={{ alignSelf: "center", width: lado, height: lado, borderRadius: 10 }}
      />
    );
  }
  return (
    <View style={{
      alignItems: "center", justifyContent: "center", alignSelf: "center",
      backgroundColor: colores.pizarraOscuro, borderColor: colores.linea, borderWidth: 1,
      borderRadius: 10, paddingVertical: cabecera ? 4 : 8, paddingHorizontal: 8,
    }}>
      <Image key={logo} source={{ uri: archivosBase + logo }} resizeMode="contain"
        style={{ width: cabecera ? (grande ? 94 : 72) : (grande ? 192 : 150), height: cabecera ? (grande ? 52 : 44) : (grande ? 94 : 72) }}
        accessibilityLabel={`Logo de ${marca.nombreInstitucion}`}
        onError={() => setErrores(previos => [...previos, logo])} />
    </View>
  );
}
