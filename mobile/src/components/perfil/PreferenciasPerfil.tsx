import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { useRef, useState } from "react";
import { Alert, TouchableOpacity, View } from "react-native";
import { mensajeDeError } from "../../api/client";
import { activarPush, avisosDisponibles, desactivarPush } from "../../push";
import { repetirRecorridoAlumno } from "../../recorrido-alumno";
import { Tarjeta, useBase } from "../../screens/comunes";
import { useSesion } from "../../sesion";
import { useTemaAlumno, type ModoAlumno } from "../../tema-alumno";
import type { PortalAlumnoParamList } from "../../utils/enlaces-portal-alumno";
import { BotonEnlace } from "../BotonEnlace";
import { Text } from "../Texto";

export function PreferenciasPerfil() {
  const base = useBase();
  const { colores, modo, setModo } = useTemaAlumno();
  return (
    <>
      <Tarjeta>
        <Text accessibilityRole="header" style={base.tituloTarjeta}>Apariencia</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Apariencia" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {(["sistema", "claro", "oscuro"] as ModoAlumno[]).map(opcion => (
            <TouchableOpacity key={opcion} accessibilityRole="radio" accessibilityLabel={opcion[0].toUpperCase() + opcion.slice(1)} aria-checked={modo === opcion}
              onPress={() => setModo(opcion)}
              style={[base.botonAccesible, { paddingHorizontal: 16, borderRadius: 10, borderWidth: 1,
                borderColor: modo === opcion ? colores.enlace : colores.linea, backgroundColor: modo === opcion ? colores.suave : colores.superficie }]}>
              <Text style={{ color: modo === opcion ? colores.enlace : colores.tinta, fontWeight: modo === opcion ? "700" : "500", textTransform: "capitalize" }}>{opcion}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Tarjeta>
      <AvisosDispositivo />
      <Tarjeta>
        <Text accessibilityRole="header" style={base.tituloTarjeta}>Ayuda</Text>
        <BotonEnlace titulo="Ver recorrido de la app" onPress={repetirRecorridoAlumno} />
      </Tarjeta>
    </>
  );
}

function AvisosDispositivo() {
  const base = useBase();
  const navegacion = useNavigation<NavigationProp<PortalAlumnoParamList>>();
  const { sesion } = useSesion();
  const pushEnCurso = useRef(false);
  const [configurandoPush, setConfigurandoPush] = useState(false);
  const configurarPush = async (activar: boolean) => {
    if (!sesion || pushEnCurso.current) return;
    pushEnCurso.current = true;
    setConfigurandoPush(true);
    try {
      if (activar) {
        const habilitado = await activarPush(sesion.sub);
        Alert.alert(
          "Notificaciones",
          habilitado
            ? "Dispositivo registrado para avisos escolares."
            : "Tu dispositivo quedó registrado. La escuela aún no habilita el envío de avisos.",
        );
      } else {
        await desactivarPush(sesion.sub);
        Alert.alert("Notificaciones", "Ya no recibirás avisos en este dispositivo.");
      }
    } catch (error) {
      Alert.alert("Notificaciones", mensajeDeError(error));
    } finally {
      pushEnCurso.current = false;
      setConfigurandoPush(false);
    }
  };

  const disponibles = avisosDisponibles();
  return (
    <Tarjeta>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Avisos en este dispositivo</Text>
      <Text style={base.secundario}>{disponibles
        ? "Recibe un aviso cuando haya novedades. Tus avisos siempre están disponibles en Inicio."
        : "Los avisos en este dispositivo no están disponibles. Consúltalos en Inicio."}</Text>
      {disponibles && <>
        <BotonEnlace titulo="Activar avisos en este dispositivo" deshabilitado={configurandoPush} ocupado={configurandoPush}
          onPress={() => { void configurarPush(true); }} />
        <BotonEnlace titulo="Desactivar avisos en este dispositivo" deshabilitado={configurandoPush} ocupado={configurandoPush}
          onPress={() => { void configurarPush(false); }} />
      </>}
      <BotonEnlace titulo="Elegir qué avisos recibir" onPress={() => navegacion.navigate("Tramites", { vista: "preferencias" })} />
    </Tarjeta>
  );
}
