import { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { api, mensajeDeError } from "../api/client";
import { ErrorCarga, Tarjeta, useBase } from "../screens/comunes";
import { useSesion } from "../sesion";
import { etiquetaAlumno, etiquetaParcial } from "../utils/etiquetas-alumno";
import { BotonEnlace } from "./BotonEnlace";
import { Paginador } from "./Paginador";
import { Text } from "./Texto";

interface Intento { id: number; materia: string; grupo: string; intento: number; estado: string }

/** La mayoría de los alumnos no recursa: sin registros no se muestra nada. */
export function RecursamientosPropios() {
  const base = useBase();
  const { sesion } = useSesion();
  const [pagina, setPagina] = useState(1);
  const [total, setTotal] = useState(0);
  const [datos, setDatos] = useState<Intento[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [consulta, setConsulta] = useState(0);
  const [seleccion, setSeleccion] = useState<number | null>(null);
  useFocusEffect(useCallback(() => {
    let vigente = true;
    setDatos([]);
    setTotal(0);
    setCargando(true);
    setError("");
    setSeleccion(null);
    api.get<{ datos: Intento[]; total: number }>("/recursamientos/me", { params: { pagina, porPagina: 10 } })
      .then((r) => {
        if (!vigente) return;
        setDatos(r.data.datos);
        setTotal(r.data.total);
      })
      .catch((e) => { if (vigente) setError(mensajeDeError(e)); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [pagina, sesion?.sub, consulta]));

  if (error) return <ErrorCarga mensaje={`No se pudieron consultar tus recursamientos. ${error}`} reintentar={() => setConsulta((v) => v + 1)} />;
  if (!datos.length) return null;
  return (
    <Tarjeta>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>Materias que recursas</Text>
      {datos.map((r) => (
        <View key={r.id}>
          <Text>{r.materia}</Text>
          <Text style={base.secundario}>Grupo {r.grupo} · Intento {r.intento} · {etiquetaAlumno(r.estado)}</Text>
          <BotonEnlace titulo={seleccion === r.id ? "Ocultar notas" : "Ver notas"} etiqueta={`Ver notas del intento ${r.intento} de ${r.materia}`}
            onPress={() => setSeleccion(seleccion === r.id ? null : r.id)} />
          {seleccion === r.id && <Notas id={r.id} />}
        </View>
      ))}
      <Paginador pagina={pagina} total={total} ocupado={cargando} cambiar={setPagina} />
    </Tarjeta>
  );
}

function Notas({ id }: { id: number }) {
  const [notas, setNotas] = useState<{ parcial: number; calificacion: number }[] | null>(null);
  const [error, setError] = useState("");
  useFocusEffect(useCallback(() => {
    let vigente = true;
    api.get(`/recursamientos/${id}`)
      .then((r) => { if (vigente) setNotas(r.data.calificaciones); })
      .catch((e) => { if (vigente) setError(mensajeDeError(e)); });
    return () => { vigente = false; };
  }, [id]));
  if (error) return <Text accessibilityRole="alert">{error}</Text>;
  if (notas === null) return <Text>Cargando notas…</Text>;
  if (!notas.length) return <Text>Aún no hay notas.</Text>;
  return <View>{notas.map((n) => <Text key={n.parcial}>{etiquetaParcial(n.parcial)}: {n.calificacion}</Text>)}</View>;
}
