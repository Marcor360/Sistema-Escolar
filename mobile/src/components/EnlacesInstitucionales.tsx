import { Linking } from "react-native";
import { useMarca } from "../marca";
import { BotonEnlace } from "./BotonEnlace";

/** Google Play exige que la app siempre enlace el aviso, aun sin marca configurada. */
const AVISO_PRIVACIDAD = "https://iua.edu.mx/aviso-de-privacidad";

/** Páginas públicas que la institución configura en la marca del alumno. */
export function EnlacesInstitucionales({ alFallar }: { alFallar: (mensaje: string) => void }) {
  const { marca } = useMarca();
  const enlaces = [
    ["Aviso de privacidad", marca.privacidadAlumno || AVISO_PRIVACIDAD],
    ["Reglamento", marca.reglamentoAlumno],
    ["Sitio oficial", marca.sitioAlumno],
  ] as const;
  return enlaces.map(([titulo, url]) => url && /^https:\/\//i.test(url)
    ? <BotonEnlace key={titulo} titulo={titulo} rol="link"
        onPress={() => void Linking.openURL(url).catch(() => alFallar("No se pudo abrir el enlace institucional."))} />
    : null);
}
