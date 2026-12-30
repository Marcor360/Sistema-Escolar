import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { Alert, AppState, TouchableOpacity } from "react-native";
import { api, mensajeDeError } from "../../api/client";
import { biometriaDisponible, borrarPreferenciaBiometrica, habilitarBiometria, preferenciaBiometrica } from "../../biometria";
import { Tarjeta, useBase } from "../../screens/comunes";
import { useSesion } from "../../sesion";
import type { PortalAlumnoParamList } from "../../utils/enlaces-portal-alumno";
import { BotonEnlace } from "../BotonEnlace";
import { CampoPassword } from "../CampoPassword";
import { EnlacesInstitucionales } from "../EnlacesInstitucionales";
import { Text } from "../Texto";
import { useEstilosPerfil } from "./estilos";

export function SeguridadPerfil() {
  return (
    <>
      <CambioPassword />
      <AccesoBiometrico />
      <SesionesAbiertas />
      <PrivacidadCuenta />
    </>
  );
}

function CambioPassword() {
  const base = useBase();
  const estilos = useEstilosPerfil();
  const { finalizarSesionLocal } = useSesion();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [cambiandoPassword, setCambiandoPassword] = useState(false);
  const cambioEnCurso = useRef(false);
  const cambiarPassword = async () => {
    if (cambioEnCurso.current) return;
    if (nueva !== confirmacion) {
      Alert.alert(
        "Revisa la contraseña",
        "La nueva contraseña y su confirmación deben coincidir.",
      );
      return;
    }
    if (!actual) {
      Alert.alert("Revisa la contraseña", "Escribe tu contraseña actual.");
      return;
    }
    if (nueva.length < 8) {
      Alert.alert(
        "Revisa la contraseña",
        "La nueva contraseña debe tener al menos 8 caracteres.",
      );
      return;
    }
    cambioEnCurso.current = true;
    setCambiandoPassword(true);
    try {
      await api.post("/auth/cambiar-password", { actual, nueva });
      await finalizarSesionLocal();
      setActual("");
      setNueva("");
      setConfirmacion("");
      Alert.alert(
        "Contraseña actualizada",
        "Por seguridad, vuelve a iniciar sesión con tu nueva contraseña.",
      );
    } catch (err) {
      Alert.alert("No se pudo actualizar", mensajeDeError(err));
    } finally {
      cambioEnCurso.current = false;
      setCambiandoPassword(false);
    }
  };

  return (
    <Tarjeta>
      <Text style={base.tituloTarjeta} accessibilityRole="header">
        Cambiar contraseña
      </Text>
      <Text style={base.secundario}>
        Usa una contraseña distinta de la temporal. Al guardarla se cerrará tu
        sesión y tendrás que volver a ingresar.
      </Text>
      <Text style={estilos.etiqueta}>Contraseña actual</Text>
      <CampoPassword
        style={estilos.input}
        value={actual}
        onChangeText={setActual}
        accessibilityLabel="Contraseña actual"
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!cambiandoPassword}
      />
      <Text style={estilos.etiqueta}>Nueva contraseña (mínimo 8)</Text>
      <CampoPassword
        style={estilos.input}
        value={nueva}
        onChangeText={setNueva}
        accessibilityLabel="Nueva contraseña, mínimo 8 caracteres"
        autoComplete="new-password"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!cambiandoPassword}
      />
      <Text style={estilos.etiqueta}>Confirmar nueva contraseña</Text>
      <CampoPassword
        style={estilos.input}
        value={confirmacion}
        onChangeText={setConfirmacion}
        accessibilityLabel="Confirmar nueva contraseña"
        autoComplete="new-password"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!cambiandoPassword}
      />
      <TouchableOpacity
        style={estilos.botonPrimario}
        disabled={cambiandoPassword}
        onPress={cambiarPassword}
        accessibilityRole="button"
        accessibilityLabel="Actualizar contraseña"
        accessibilityState={{ disabled: cambiandoPassword }}
      >
        <Text
          style={estilos.botonPrimarioTexto}
        >
          {cambiandoPassword ? "Actualizando…" : "Actualizar contraseña"}
        </Text>
      </TouchableOpacity>
    </Tarjeta>
  );
}

function AccesoBiometrico() {
  const base = useBase();
  const { sesion } = useSesion();
  const [bioDisponible, setBioDisponible] = useState(() => biometriaDisponible());
  const [bioActiva, setBioActiva] = useState(false);
  const [bioEnCurso, setBioEnCurso] = useState(false);
  useEffect(() => {
    let vigente = true;
    void preferenciaBiometrica().then((id) => {
      if (vigente) setBioActiva(id === sesion?.sub);
    }).catch(() => { if (vigente) setBioActiva(false); });
    return () => { vigente = false; };
  }, [sesion?.sub]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (estado) => {
      if (estado === "active") setBioDisponible(biometriaDisponible());
    });
    return () => listener.remove();
  }, []);
  const configurarBiometria = async () => {
    if (!sesion || bioEnCurso) return;
    setBioEnCurso(true);
    try {
      if (bioActiva) {
        await borrarPreferenciaBiometrica();
        setBioActiva(false);
        Alert.alert("Acceso biométrico", "Se desactivó el acceso con huella o rostro.");
      } else {
        await habilitarBiometria(sesion.sub);
        setBioActiva(true);
        Alert.alert("Acceso biométrico", "Tu información quedará bloqueada al salir de la app o tras 30 minutos sin actividad. Podrás volver con tu huella o rostro mientras la sesión siga vigente.");
      }
    } catch (error) {
      Alert.alert("Acceso biométrico", mensajeDeError(error));
    } finally { setBioEnCurso(false); }
  };
  const explicacion = bioDisponible
    ? "Usa la huella o el rostro configurados en el teléfono para desbloquear tu sesión. No guardamos datos biométricos ni contraseñas."
    : bioActiva
      ? "La biometría ya no está disponible en este teléfono. Puedes desactivar este acceso y volver a configurarlo después."
      : "Este teléfono no tiene autenticación biométrica compatible y configurada.";
  return (
    <Tarjeta>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Acceso con huella o rostro</Text>
      <Text style={base.secundario}>{explicacion}</Text>
      <BotonEnlace
        titulo={bioEnCurso ? "Comprobando…" : bioActiva ? "Desactivar acceso biométrico" : "Activar acceso con huella o rostro"}
        etiqueta={bioActiva ? "Desactivar acceso biométrico" : "Activar acceso biométrico"}
        deshabilitado={(!bioDisponible && !bioActiva) || bioEnCurso} ocupado={bioEnCurso}
        onPress={() => { void configurarBiometria(); }} />
      <Text style={base.secundario}>Tras 30 minutos sin actividad, la app se bloquea si activaste este acceso; de otro modo, cierra tu sesión.</Text>
    </Tarjeta>
  );
}

function SesionesAbiertas() {
  const base = useBase();
  const navegacion = useNavigation<NavigationProp<PortalAlumnoParamList>>();
  return (
    <Tarjeta>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Sesiones abiertas</Text>
      <Text style={base.secundario}>Revisa en qué dispositivos está abierta tu cuenta y cierra los que no reconozcas.</Text>
      <BotonEnlace titulo="Ver mis sesiones" onPress={() => navegacion.navigate("Tramites", { vista: "sesiones" })} />
    </Tarjeta>
  );
}

function PrivacidadCuenta() {
  const base = useBase();
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const enCurso = useRef(false);
  // La misma clave permite reintentar sin duplicar la solicitud.
  const clave = useRef(randomUUID());
  const solicitarEliminacion = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setEnviando(true);
    setMensaje("");
    try {
      const { data } = await api.post<{ id: number }>("/seguimiento/tramites", {
        clave: clave.current,
        tipo: "ELIMINACION_CUENTA",
        detalle: "Solicito la eliminación de mi cuenta y de mis datos personales.",
      });
      clave.current = randomUUID();
      setMensaje(`Solicitud registrada con el folio #${data.id}. Consulta su avance en Ventanilla de trámites.`);
    } catch (error) {
      setMensaje(mensajeDeError(error));
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  };
  const confirmar = () => Alert.alert(
    "Solicitar eliminación de cuenta",
    "La escuela revisará tu solicitud. Al completarse perderás el acceso a la app. Se conservarán los registros escolares y de pago que la ley exige.",
    [
      { text: "Cancelar", style: "cancel" },
      { text: "Enviar solicitud", style: "destructive", onPress: () => { void solicitarEliminacion(); } },
    ],
  );
  return (
    <Tarjeta>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Privacidad y cuenta</Text>
      <EnlacesInstitucionales alFallar={setMensaje} />
      <Text style={base.secundario}>Puedes pedir que se eliminen tu cuenta y tus datos personales.</Text>
      <BotonEnlace titulo={enviando ? "Enviando…" : "Solicitar eliminación de cuenta"} etiqueta="Solicitar eliminación de cuenta"
        peligro deshabilitado={enviando} ocupado={enviando} onPress={confirmar} />
      {mensaje !== "" && <Text accessibilityRole="alert">{mensaje}</Text>}
    </Tarjeta>
  );
}
