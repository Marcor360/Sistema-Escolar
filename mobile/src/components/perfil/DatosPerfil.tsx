import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useState } from "react";
import { Alert, AppState, TextInput, TouchableOpacity, View } from "react-native";
import { api, mensajeDeError } from "../../api/client";
import { Tarjeta, useBase } from "../../screens/comunes";
import { useSesion } from "../../sesion";
import { useTemaAlumno } from "../../tema-alumno";
import { espacio } from "../../theme";
import { ocultarCurp } from "../../utils/curp-privada";
import { etiquetaAlumno } from "../../utils/etiquetas-alumno";
import { fechaEscolar } from "../../utils/fecha-evento";
import { Text } from "../Texto";
import { useEstilosPerfil } from "./estilos";
import type { Perfil } from "./tipos";

export function DatosPerfil({ perfil, actualizar }: { perfil: Perfil; actualizar: (perfil: Perfil) => void }) {
  const base = useBase();
  const estilos = useEstilosPerfil();
  const { colores } = useTemaAlumno();
  const { sesion } = useSesion();
  const [edicion, setEdicion] = useState<{
    correoPersonal: string; telefono: string; fechaNacimiento: string;
    tutorNombre: string; tutorTelefono: string; direccion: string;
  } | null>(null);
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState("");
  const guardarPerfil = async () => {
    if (!edicion || guardandoPerfil) return;
    setGuardandoPerfil(true);
    setErrorEdicion("");
    try {
      const { data } = await api.patch<Perfil>("/alumnos/me/perfil", {
        correoPersonal: edicion.correoPersonal.trim() || null,
        telefono: edicion.telefono.trim() || null,
        fechaNacimiento: edicion.fechaNacimiento.trim() || null,
        tutorNombre: edicion.tutorNombre.trim() || null,
        tutorTelefono: edicion.tutorTelefono.trim() || null,
        direccion: edicion.direccion.trim() || null,
      });
      actualizar(data);
      setEdicion(null);
      Alert.alert("Información actualizada", "Tus datos personales se guardaron correctamente.");
    } catch (error) {
      setErrorEdicion(mensajeDeError(error));
    } finally {
      setGuardandoPerfil(false);
    }
  };
  const [mostrarCurp, setMostrarCurp] = useState(false);
  useFocusEffect(useCallback(() => () => setMostrarCurp(false), []));
  useEffect(() => {
    if (!mostrarCurp) return;
    const timer = setTimeout(() => setMostrarCurp(false), 30_000);
    return () => clearTimeout(timer);
  }, [mostrarCurp]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (estado) => { if (estado !== "active") setMostrarCurp(false); });
    return () => listener.remove();
  }, []);
  return (
    <>
      <Tarjeta>
        <Text style={base.tituloTarjeta}>{perfil.usuario?.nombreCompleto || sesion?.nombre}</Text>
        <Text style={base.secundario}>{sesion?.email}</Text>
                    {perfil.usuario && <View style={{ marginTop: espacio.md, paddingVertical: espacio.sm, borderBottomWidth: 1, borderColor: colores.linea }}>
              <Text accessibilityRole="header" style={base.tituloTarjeta}>Identidad académica</Text>
              <Text style={base.secundario}>Nombre: {perfil.usuario.nombre}</Text>
              {perfil.usuario.segundoNombre ? <Text style={base.secundario}>Segundo nombre: {perfil.usuario.segundoNombre}</Text> : null}
              <Text style={base.secundario}>Primer apellido: {perfil.usuario.apellidoPaterno}</Text>
              {perfil.usuario.apellidoMaterno ? <Text style={base.secundario}>Segundo apellido: {perfil.usuario.apellidoMaterno}</Text> : null}
            </View>}
            <Text style={[base.secundario, { marginTop: 8 }]}>
              Matrícula: {perfil.matricula}
            </Text>
            {perfil.curp && (
              <>
                <Text style={base.secundario}>CURP: {mostrarCurp ? perfil.curp : ocultarCurp(perfil.curp)}</Text>
                <TouchableOpacity style={base.botonAccesible} accessibilityRole="button"
                  accessibilityLabel={mostrarCurp ? "Ocultar CURP" : "Mostrar CURP completa"}
                  accessibilityState={{ expanded: mostrarCurp }}
                  onPress={() => setMostrarCurp((actual) => !actual)}>
                  <Text style={{ color: colores.enlace, fontWeight: "600" }}>{mostrarCurp ? "Ocultar CURP" : "Mostrar mi CURP"}</Text>
                </TouchableOpacity>
              </>
            )}
            {perfil.tutorNombre && (
              <Text style={base.secundario}>Tutor: {perfil.tutorNombre}</Text>
            )}
            <Text style={base.secundario}>Estatus: {etiquetaAlumno(perfil.estatus)}</Text>
            <Text style={base.secundario}>Correo personal: {perfil.usuario?.correoPersonal || "Sin registrar"}</Text>
            <Text style={base.secundario}>Teléfono: {perfil.usuario?.telefono || "Sin registrar"}</Text>
            <Text style={base.secundario}>Nacimiento: {perfil.fechaNacimiento ? fechaEscolar(perfil.fechaNacimiento) : "Sin registrar"}</Text>
            <Text style={base.secundario}>Teléfono del tutor: {perfil.tutorTelefono || "Sin registrar"}</Text>
            <Text style={base.secundario}>Dirección: {perfil.direccion || "Sin registrar"}</Text>
      </Tarjeta>
      <Tarjeta>
        <Text style={base.tituloTarjeta} accessibilityRole="header">Mis datos de contacto</Text>
        <Text style={base.secundario}>Puedes corregir estos datos. Tu nombre, matrícula, CURP y correo institucional no se pueden cambiar aquí.</Text>
        {edicion === null
          ? <TouchableOpacity style={base.botonAccesible} accessibilityRole="button"
              accessibilityLabel="Editar mis datos de contacto" onPress={() => {
                setErrorEdicion("");
                setEdicion({
                  correoPersonal: perfil.usuario?.correoPersonal || "",
                  telefono: perfil.usuario?.telefono || "",
                  fechaNacimiento: perfil.fechaNacimiento || "",
                  tutorNombre: perfil.tutorNombre || "",
                  tutorTelefono: perfil.tutorTelefono || "",
                  direccion: perfil.direccion || "",
                });
              }}>
              <Text style={{ color: colores.enlace, fontWeight: "600" }}>Editar mis datos de contacto</Text>
            </TouchableOpacity>
          : <>
              {([
                ["correoPersonal", "Correo personal", "email-address", 120, false],
                ["fechaNacimiento", "Fecha de nacimiento (AAAA-MM-DD)", "numbers-and-punctuation", 10, false],
                ["telefono", "Teléfono", "phone-pad", 20, false],
                ["tutorNombre", "Nombre del tutor", "default", 120, false],
                ["tutorTelefono", "Teléfono del tutor", "phone-pad", 20, false],
                ["direccion", "Dirección", "default", 200, true],
              ] as const).map(([campo, etiqueta, teclado, maximo, multilinea]) => (
                <View key={campo}>
                <Text style={estilos.etiqueta}>{etiqueta}</Text>
                <TextInput style={estilos.input} accessibilityLabel={etiqueta}
                  value={edicion[campo]}
                  onChangeText={(valor) => setEdicion((anterior) => anterior && { ...anterior, [campo]: valor })}
                  keyboardType={teclado} maxLength={maximo} multiline={multilinea}
                  autoCapitalize={campo === "correoPersonal" ? "none" : "sentences"}
                  autoCorrect={campo !== "correoPersonal"} editable={!guardandoPerfil}
                />
                </View>
              ))}
              {errorEdicion ? <Text style={{ color: colores.peligro }} accessibilityRole="alert">{errorEdicion}</Text> : null}
              <TouchableOpacity style={estilos.botonPrimario} accessibilityRole="button"
                disabled={guardandoPerfil} accessibilityState={{ busy: guardandoPerfil, disabled: guardandoPerfil }}
                onPress={() => { void guardarPerfil(); }}>
                <Text style={estilos.botonPrimarioTexto}>{guardandoPerfil ? "Guardando…" : "Guardar mis datos"}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={base.botonAccesible} accessibilityRole="button"
                disabled={guardandoPerfil} onPress={() => setEdicion(null)}>
                <Text>Cancelar</Text>
              </TouchableOpacity>
            </>
        }
      </Tarjeta>
    </>
  );
}
