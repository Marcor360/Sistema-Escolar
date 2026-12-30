import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { version } from "../../package.json";
import { api, mensajeDeError } from "../api/client";
import { crearControlLectura } from "../api/lectura-vigente";
import { BotonEnlace } from "../components/BotonEnlace";
import { FilaOpciones } from "../components/FilaOpciones";
import { DatosPerfil } from "../components/perfil/DatosPerfil";
import { PreferenciasPerfil } from "../components/perfil/PreferenciasPerfil";
import { SeguridadPerfil } from "../components/perfil/SeguridadPerfil";
import type { Perfil } from "../components/perfil/tipos";
import { Text } from "../components/Texto";
import { useSesion } from "../sesion";
import { useEstilosAlumno, type ColoresAlumno } from "../tema-alumno";
import { tipografia } from "../theme";
import { useDisenoAlumno } from "../use-diseno-alumno";
import { ErrorCarga, GuiaPantalla, Tarjeta, useBase } from "./comunes";

const SECCIONES = [
  { valor: "datos", titulo: "Mis datos" },
  { valor: "seguridad", titulo: "Seguridad" },
  { valor: "preferencias", titulo: "Preferencias" },
] as const;
type Seccion = (typeof SECCIONES)[number]["valor"];

export default function PerfilScreen({ abrirDocumentos, abrirCarrera }: { abrirDocumentos?: () => void; abrirCarrera?: () => void } = {}) {
  const base = useBase();
  const estilos = useEstilosAlumno(crearEstilos);
  const diseno = useDisenoAlumno();
  const { cerrar } = useSesion();
  const [seccion, setSeccion] = useState<Seccion>("datos");
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [errorPerfil, setErrorPerfil] = useState("");
  const [cargandoPerfil, setCargandoPerfil] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const cierreEnCurso = useRef(false);
  const lectura = useRef(crearControlLectura());

  const cargarPerfil = useCallback(() => {
    setErrorPerfil("");
    setCargandoPerfil(true);
    void lectura.current.cargar(
      () => api.get<Perfil>("/alumnos/me/perfil"),
      (respuesta) => setPerfil(respuesta.data),
      (fallo) => {
        setPerfil(null);
        setErrorPerfil(mensajeDeError(fallo));
      },
      () => setCargandoPerfil(false),
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarPerfil();
      return () => lectura.current.invalidar();
    }, [cargarPerfil]),
  );

  return (
    <ScrollView
      contentContainerStyle={base.contenidoLista}
      style={[base.pantalla, diseno.pantalla]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <GuiaPantalla titulo="Mi perfil" detalle="Tus datos, tu acceso y tus preferencias." />
      <View style={estilos.secciones}>
        <FilaOpciones etiqueta="Secciones de mi perfil" opciones={SECCIONES} valor={seccion} cambiar={setSeccion} />
      </View>
      {seccion === "datos" && <>
        {errorPerfil !== "" && <ErrorCarga mensaje={errorPerfil} reintentar={cargarPerfil} />}
        {cargandoPerfil && !perfil && <ActivityIndicator accessibilityLabel="Cargando perfil del alumno" />}
        {perfil && <DatosPerfil perfil={perfil} actualizar={setPerfil} />}
        {abrirCarrera && <Tarjeta>
          <Text style={base.tituloTarjeta} accessibilityRole="header">Mi carrera</Text>
          <Text style={base.secundario}>Plan de estudios, avance y créditos.</Text>
          <BotonEnlace titulo="Ver mi carrera" etiqueta="Consultar mi carrera" onPress={abrirCarrera} />
        </Tarjeta>}
        <Tarjeta>
          <Text style={base.tituloTarjeta} accessibilityRole="header">Mis documentos</Text>
          <Text style={base.secundario}>Boletas en PDF y materiales de clase.</Text>
          <BotonEnlace titulo="Ver mis documentos y boletas" etiqueta="Ver mis documentos" onPress={abrirDocumentos} deshabilitado={!abrirDocumentos} />
        </Tarjeta>
      </>}
      {seccion === "seguridad" && <SeguridadPerfil />}
      {seccion === "preferencias" && <PreferenciasPerfil />}
      <TouchableOpacity
        style={estilos.boton}
        disabled={cerrando}
        accessibilityState={{ disabled: cerrando, busy: cerrando }}
        onPress={() => {
          Alert.alert(
            "Cerrar sesión",
            "Se eliminarán tus datos temporales y el acceso biométrico de este dispositivo. Para volver necesitarás tu correo y contraseña.",
            [
              { text: "Cancelar", style: "cancel" },
              {
                text: "Cerrar sesión",
                onPress: () => {
                  if (cierreEnCurso.current) return;
                  cierreEnCurso.current = true;
                  setCerrando(true);
                  void cerrar()
                    .catch((error: unknown) =>
                      Alert.alert(
                        "No se pudo cerrar sesión",
                        mensajeDeError(error),
                      ),
                    )
                    .finally(() => {
                      cierreEnCurso.current = false;
                      setCerrando(false);
                    });
                },
              },
            ],
          );
        }}
        accessibilityRole="button"
      >
        <Text style={estilos.botonTexto}>
          {cerrando ? "Cerrando…" : "Cerrar sesión"}
        </Text>
      </TouchableOpacity>
      <Text style={[base.secundario, estilos.version]}>{Platform.OS === "web" ? "Versión del portal" : "Versión de la aplicación"}: {version}</Text>
    </ScrollView>
  );
}

const crearEstilos = (colores: ColoresAlumno) => StyleSheet.create({
  secciones: { marginBottom: 16 },
  boton: {
    marginTop: 8,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colores.peligro,
    borderRadius: 8,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  botonTexto: { color: colores.peligro, fontSize: tipografia.cuerpo },
  version: { marginTop: 16 },
});
