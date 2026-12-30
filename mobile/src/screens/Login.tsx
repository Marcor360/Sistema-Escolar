import { useEstilosAlumno, type ColoresAlumno } from "../tema-alumno";
import { LogoInstitucional } from '../components/LogoInstitucional';
import { CampoPassword } from '../components/CampoPassword';
import { useDisenoAlumno } from "../use-diseno-alumno";
import { useRef, useState } from "react";
import type { TextInputInstance } from "react-native";
import {
  Image, Linking,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Text } from "../components/Texto";
import { useSesion } from "../sesion";
import { archivosBase, mensajeDeError } from "../api/client";
import { radio, espacio, tipografia, textoSobreFondo } from "../theme";
import { useMarca } from "../marca";
import ActivarCuentaScreen from "./ActivarCuenta";

export default function LoginScreen({ aviso = "" }: { aviso?: string } = {}) {
  const estilos = useEstilosAlumno(crearEstilos);
  const { iniciar } = useSesion();
  const diseno = useDisenoAlumno();
  const { marca } = useMarca();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const enCurso = useRef(false);
  const [activacionVisible, setActivacionVisible] = useState(false);
  const [recuperacionVisible, setRecuperacionVisible] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  const entrar = async () => {
    if (enCurso.current || !email.trim() || !password) return;
    enCurso.current = true;
    setError("");
    setEnviando(true);
    try {
      await iniciar(email.trim(), password);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  };

  if (recuperacionVisible) return <ActivarCuentaScreen recuperacion correoInicial={email} volver={() => setRecuperacionVisible(false)} />;
  if (activacionVisible) return <ActivarCuentaScreen correoInicial={email} volver={() => setActivacionVisible(false)} />;

  return (
    <KeyboardAvoidingView testID="pantalla-acceso-alumno"
      style={[estilos.fondo, { backgroundColor: marca.colorPrimario }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {marca.fondoAlumnoUrl && <Image accessible={false} source={{uri: archivosBase + marca.fondoAlumnoUrl}} resizeMode="cover" style={[StyleSheet.absoluteFill, {width:"100%", height:"100%"}]} />}
      <ScrollView
        contentContainerStyle={[estilos.desplazamiento,{paddingHorizontal:diseno.lateral}]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[estilos.caja, { borderTopColor: marca.colorAcento, padding:diseno.compacto?16:24 }]}>
          <View style={{ marginBottom: 16 }}><LogoInstitucional /></View>
          <Text style={estilos.titulo} accessibilityRole="header">
            {marca.bienvenidaAlumno || marca.nombrePortalAlumno || 'Sistema Escolar Portal Alumno'}
          </Text>
          <Text style={estilos.descripcion}>
            {marca.descripcionAlumno || "Consulta materias, entrega tareas y revisa tus calificaciones y pagos. Ingresa con tu correo institucional."}
          </Text>
          {!!marca.avisoAlumno && <Text style={estilos.ayuda}>{marca.avisoAlumno}</Text>}
          {aviso !== "" && <Text accessibilityRole="alert" style={estilos.ayuda}>{aviso}</Text>}
          <Text style={estilos.etiqueta}>Correo institucional</Text>
          <TextInput
            style={estilos.input}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            accessibilityLabel="Correo institucional"
            autoComplete="email"
            autoCorrect={false}
            editable={!enviando}
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <Text style={estilos.etiqueta}>Contraseña</Text>
          <CampoPassword
            style={estilos.input}
            ref={passwordRef}
            value={password}
            onChangeText={setPassword}
            accessibilityLabel="Contraseña"
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!enviando}
            returnKeyType="go"
            onSubmitEditing={() => {
              void entrar();
            }}
          />
          {error !== "" && (
            <Text style={estilos.error} accessibilityRole="alert">
              {error}
            </Text>
          )}
          <TouchableOpacity
            style={[estilos.boton, { backgroundColor: marca.colorPrimario }]}
            onPress={entrar}
            disabled={enviando || !email.trim() || !password}
            accessibilityRole="button"
            accessibilityLabel={
              enviando ? "Verificando credenciales" : "Entrar"
            }
            accessibilityState={{
              disabled: enviando || !email.trim() || !password,
            }}
          >
            <Text
              style={[
                estilos.botonTexto,
                { color: textoSobreFondo(marca.colorPrimario) },
              ]}
            >
              {enviando ? "Verificando…" : "Entrar"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={estilos.controlPassword} disabled={enviando} onPress={() => { setPassword(""); setActivacionVisible(true); }} accessibilityRole="button" accessibilityLabel="Activar mi cuenta por primera vez">
            <Text>Activar mi cuenta por primera vez</Text>
          </TouchableOpacity>
          <TouchableOpacity style={estilos.controlPassword} disabled={enviando} onPress={() => { setPassword(""); setError(""); setRecuperacionVisible(true); }} accessibilityRole="button" accessibilityLabel="¿Olvidaste tu contraseña?"><Text>¿Olvidaste tu contraseña?</Text></TouchableOpacity>
          <Text style={estilos.ayuda}>Si no puedes acceder a tu correo institucional, contacta a Control escolar. El personal utiliza el portal web.</Text>
          {!!marca.contactoAlumno && <Text style={estilos.descripcion}>{marca.contactoAlumno}</Text>}
          {([["Aviso de privacidad", marca.privacidadAlumno], ["Reglamento", marca.reglamentoAlumno], ["Sitio oficial", marca.sitioAlumno]] as const).map(([label,url]) =>
            url && /^https:\/\//i.test(url) ? <TouchableOpacity key={label} accessibilityRole="link" style={estilos.controlPassword} onPress={() => void Linking.openURL(url).catch(() => setError("No se pudo abrir el enlace institucional."))}><Text>{label}</Text></TouchableOpacity> : null)}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const crearEstilos = (colores: ColoresAlumno) => StyleSheet.create({
  fondo: { flex: 1, backgroundColor: colores.pizarra },
  desplazamiento: {
    flexGrow: 1,
    justifyContent: "center",
    padding: espacio.lg,
    paddingVertical: espacio.xxl,
  },
  controlPassword: {
    minHeight: 44,
    justifyContent: "center",
    marginBottom: espacio.sm,
  },
  ayuda: {
    color: colores.gris,
    fontSize: tipografia.secundaria,
    marginTop: espacio.lg,
  },
  caja: {
    width:"100%", maxWidth:480, alignSelf:"center",
    backgroundColor: colores.papel,
    padding: espacio.xl,
    borderTopWidth: 4,
    borderTopColor: colores.dorado,
    borderRadius: radio.lg,
  },
  titulo: {
    fontSize: tipografia.titulo,
    textAlign: "center",
    marginBottom: 4,
    color: colores.tinta,
    fontWeight: "700",
  },
  descripcion: {
    fontSize: tipografia.secundaria,
    textAlign: "center",
    color: colores.gris,
    marginBottom: espacio.xl,
  },
  etiqueta: {
    fontSize: tipografia.secundaria,
    color: colores.gris,
    marginBottom: espacio.sm,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderColor: colores.linea,
    backgroundColor: colores.superficie,
    minHeight: 48,
    paddingHorizontal: espacio.md,
    paddingVertical: espacio.sm,
    marginBottom: espacio.lg,
    color: colores.tinta,
    borderRadius: radio.sm,
    fontSize: tipografia.cuerpo,
  },
  error: { color: colores.peligro, marginBottom: 10 },
  boton: {
    minHeight: 48,
    backgroundColor: colores.pizarra,
    paddingVertical: espacio.md,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radio.sm,
  },
  botonTexto: { color: "#fff", fontSize: tipografia.cuerpo, fontWeight: "700" },
});
