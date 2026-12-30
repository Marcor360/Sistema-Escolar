import type { VistaSeguimientoAlumno } from '../recorrido-alumno';
import { Platform, ScrollView } from 'react-native';
import { CalendarioCiclo } from '../components/CalendarioCiclo';
import { HorarioAlumno } from '../components/HorarioAlumno';
import { SeguimientoAlumno } from '../components/SeguimientoAlumno';
import { useDisenoAlumno } from '../use-diseno-alumno';
import { useBase, BannerAlumno } from './comunes';

export function CalendarioAlumnoScreen({route,navigation}:{route?:{params?:{mes?:string;cicloId?:number}};navigation?:{setParams:(p:{mes?:string;cicloId?:number})=>void}}) {
  const base = useBase();
  const diseno = useDisenoAlumno();
  return <ScrollView style={[base.pantalla, diseno.pantalla]} contentContainerStyle={base.contenidoLista}>
    <BannerAlumno titulo="Calendario escolar" icono="calendar" detalle="Consulta tu horario de clases, las fechas y los eventos de tu ciclo escolar." />
    <HorarioAlumno />
    <CalendarioCiclo abiertoInicial contexto={route?.params} recordar={p=>navigation?.setParams(p)} />
  </ScrollView>;
}

export function TramitesAlumnoScreen({ route, navigation }: { route?: { params?: { vista?: VistaSeguimientoAlumno } }; navigation?: { setParams: (p: { vista?: VistaSeguimientoAlumno }) => void } }) {
  const base = useBase();
  const diseno = useDisenoAlumno();
  return <ScrollView style={[base.pantalla, diseno.pantalla]} contentContainerStyle={base.contenidoLista} keyboardShouldPersistTaps="handled">
    <BannerAlumno titulo="Ventanilla de trámites" icono="document" detalle="Solicita documentos, revisa tus asistencias y da seguimiento a tus solicitudes." />
    <SeguimientoAlumno key={route?.params?.vista ?? "tramites"} abiertoInicial vistaInicial={route?.params?.vista ?? "tramites"} cambiarVista={Platform.OS === "web" ? vista => navigation?.setParams({ vista: vista === "tramites" ? undefined : vista }) : undefined} />
  </ScrollView>;
}
