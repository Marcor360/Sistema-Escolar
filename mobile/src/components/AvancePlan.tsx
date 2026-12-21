import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, mensajeDeError } from '../api/client';
import { crearControlLectura } from '../api/lectura-vigente';
import { useSesion } from '../sesion';
import { useTemaAlumno } from '../tema-alumno';
import { Text } from './Texto';
import { Paginador } from './Paginador';
import { BannerAlumno, ErrorCarga, useBase, Vacio } from '../screens/comunes';
import { useDisenoAlumno } from '../use-diseno-alumno';

type Estado = 'ACREDITADA'|'EN_CURSO'|'NO_ACREDITADA'|'POR_CURSAR'|'PENDIENTE'|'POR_CONCILIAR'|'SIN_REGLA';
type Materia = {id:number;periodo:number|null;nombre:string;estado:string;codigoEstado:Estado;creditos:number|null;tipo:string|null;resolucionRegistrada:boolean};
type Plan = {
  id:number;carrera:string;version:string;plantel:string;nivel:string;rvoeReferencia:string|null;acreditadas:number|null;
  resumen:{total:number;conteos:Record<Estado,number>|null;porcentaje:number|null;creditosPlan:number|null;creditosAcreditados:number|null;conclusionCurricular:boolean|null};
  materias:Materia[];
  revisionCurricular?:number|null;revisionReferencia?:number|null;
  egresoDocumental?:{tipo:'NO_ADEUDO'|'SERVICIO_SOCIAL'|'CONCLUSION';estado:string;fecha:string|null}[];
  desglose?:{obligatorias:{total:number;acreditadas:number|null};optativas:{total:number;acreditadas:number|null};sinTipo:number};
};
const filtros: {codigo:Estado;nombre:string}[] = [
  {codigo:'ACREDITADA',nombre:'Acreditadas'},{codigo:'EN_CURSO',nombre:'En curso'},
  {codigo:'NO_ACREDITADA',nombre:'No acreditadas'},{codigo:'POR_CURSAR',nombre:'Por cursar'},
  {codigo:'PENDIENTE',nombre:'Pendientes'},{codigo:'POR_CONCILIAR',nombre:'Por conciliar'},
];
type Seccion='plan'|'creditos'|'egreso';
type PeriodoFiltro = number | 'TODOS' | 'SIN_PERIODO';
const normalizarBusqueda = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const nombrePeriodo = (periodo: number | null) => periodo === null ? 'Periodo sin confirmar' : 'Periodo ' + periodo;

export function AvancePlan({abrirHistorial,abrirDocumentos}:{abrirHistorial?:()=>void;abrirDocumentos?:()=>void}={}) {
  const base=useBase(),diseno=useDisenoAlumno();
  const {colores}=useTemaAlumno(),{sesion}=useSesion();
  const control=useRef(crearControlLectura());
  const [respuesta,setRespuesta]=useState<{usuario:number;planes:Plan[]}|null>(null);
  const [seleccion,setSeleccion]=useState<number|null>(null),[seccion,setSeccion]=useState<Seccion>('plan');
  const [filtro,setFiltro]=useState<Estado|'TODAS'>('TODAS'),[pagina,setPagina]=useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [periodoFiltro, setPeriodoFiltro] = useState<PeriodoFiltro>('TODOS');
  const [error,setError]=useState(''),[ocupado,setOcupado]=useState(false);
  const sub=sesion?.sub;
  const cargar=useCallback(()=>{
    if(!sub)return;
    setRespuesta(null);setError('');setOcupado(true);
    void control.current.cargar(
      ()=>api.get<Plan[]>('/academico/control-curricular/mi-avance'),
      ({data})=>{setRespuesta({usuario:sub,planes:data});setSeleccion(prev=>data.some(p=>p.id===prev)?prev:data[0]?.id??null);setPagina(1);setFiltro('TODAS');setBusqueda('');setPeriodoFiltro('TODOS');},
      e=>setError(mensajeDeError(e)),()=>setOcupado(false),
    );
  },[sub]);
  useFocusEffect(useCallback(()=>{cargar();return ()=>{control.current.invalidar();setRespuesta(null);setOcupado(false);setError('');};},[cargar]));
  const planes=respuesta&&respuesta.usuario===sub?respuesta.planes:null;
  const plan=planes?.find(p=>p.id===seleccion);
  const cambiarFiltro=(f:Estado|'TODAS')=>{setFiltro(f);setPagina(1);setSeccion('plan');};
  const limpiarFiltros = () => { cambiarFiltro('TODAS'); setBusqueda(''); setPeriodoFiltro('TODOS'); };
  const periodos = [...new Set((plan?.materias ?? []).flatMap(m => m.periodo === null ? [] : [m.periodo]))].sort((a,b) => a-b);
  const sinPeriodo = plan?.materias.some(m => m.periodo === null) ?? false;
  const termino = normalizarBusqueda(busqueda);
  const materias = (plan?.materias ?? [])
    .filter(m => (filtro === 'TODAS' || m.codigoEstado === filtro)
      && (periodoFiltro === 'TODOS' || (periodoFiltro === 'SIN_PERIODO' ? m.periodo === null : m.periodo === periodoFiltro))
      && normalizarBusqueda(m.nombre).includes(termino))
    .sort((a,b)=>(a.periodo??Infinity)-(b.periodo??Infinity)||a.nombre.localeCompare(b.nombre,'es')||a.id-b.id);
  const paginaMaterias = materias.slice((pagina-1)*10,pagina*10);
  const filtrarPeriodo = (periodo: PeriodoFiltro) => { setPeriodoFiltro(periodo); setPagina(1); };
  const filtrado = filtro !== 'TODAS' || periodoFiltro !== 'TODOS' || !!termino;
  const enlace=(texto:string,onPress:()=>void,activo=false)=>(
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={texto} accessibilityState={{selected:activo}} onPress={onPress} style={[base.botonAccesible,{borderColor:activo?colores.enlace:colores.linea,borderWidth:1,borderRadius:8,paddingHorizontal:12}]}>
      <Text style={{color:colores.enlace,fontWeight:'600'}}>{texto}</Text>
    </TouchableOpacity>
  );
  const tono=(e:Estado)=>e==='ACREDITADA'?colores.exito:e==='NO_ACREDITADA'?colores.peligro:e==='POR_CONCILIAR'||e==='PENDIENTE'?colores.avisoTexto:colores.tinta;
  return <ScrollView style={[base.pantalla,diseno.pantallaScroll]} contentContainerStyle={[base.contenidoLista,diseno.contenidoScroll]}>
    <BannerAlumno titulo="Mi carrera" detalle="Consulta tu programa, avance curricular y créditos documentados." icono="chart"/>
    {ocupado&&<ActivityIndicator accessibilityLabel="Cargando mi carrera"/>}
    {!!error&&<ErrorCarga mensaje={error} reintentar={cargar}/>}
    {!ocupado&&!error&&planes?.length===0&&<Vacio mensaje="Todavía no hay un plan de estudios disponible en tu expediente. Consulta a Control Escolar."/>}
    {planes&&planes.length>1&&<View style={base.tarjeta}><Text accessibilityRole="header" style={base.tituloTarjeta}>Mis programas</Text>
      {planes.map(p=><View key={p.id}>{enlace(p.carrera+' · '+p.plantel+' · '+p.version,()=>{setSeleccion(p.id);limpiarFiltros();},seleccion===p.id)}</View>)}
    </View>}
    {plan&&<><View style={base.tarjeta}>
      <Text accessibilityRole="header" style={[base.tituloPantalla,{fontSize:24}]}>{plan.carrera}</Text>
      <Text style={base.secundario}>{plan.plantel} · {plan.nivel} · Plan {plan.version}</Text>
      <Text style={base.secundario}>{plan.revisionCurricular!=null?'Revisión curricular vinculada: '+plan.revisionCurricular:plan.revisionReferencia!=null?'Distribución de referencia '+plan.revisionReferencia+'; pendiente de vincular a tu expediente.':'Distribución pendiente de confirmar.'}</Text>
      {!!plan.rvoeReferencia&&<Text style={base.secundario}>RVOE de referencia del plan: {plan.rvoeReferencia}</Text>}
      {plan.resumen.porcentaje!==null?<><Text style={[base.tituloPantalla,{fontSize:36,color:colores.exito}]}>{plan.resumen.porcentaje}%</Text>
      <View accessible accessibilityLabel={'Avance curricular '+plan.resumen.porcentaje+' por ciento'} style={{height:10,borderRadius:5,backgroundColor:colores.suave,overflow:'hidden'}}>
        <View style={{width:(plan.resumen.porcentaje+'%') as `${number}%`,height:10,backgroundColor:colores.exito,borderRadius:5}}/>
      </View>
      <Text style={base.secundario}>{plan.acreditadas} de {plan.resumen.total} materias acreditadas</Text></>:<Text style={base.secundario}>El porcentaje de acreditación aún no está disponible para este plan.</Text>}
      {plan.resumen.conteos&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
        {filtros.map(f=><TouchableOpacity key={f.codigo} accessibilityRole="button" accessibilityLabel={f.nombre+': '+plan.resumen.conteos?.[f.codigo]} accessibilityState={{selected:filtro===f.codigo}} onPress={()=>cambiarFiltro(f.codigo)} style={{flexBasis:'46%',flexGrow:1,minHeight:64,padding:10,borderWidth:1,borderRadius:10,borderColor:filtro===f.codigo?colores.enlace:colores.linea}}>
          <Text style={{fontSize:24,fontWeight:'700',color:tono(f.codigo)}}>{plan.resumen.conteos?.[f.codigo]}</Text><Text style={base.secundario}>{f.nombre}</Text>
        </TouchableOpacity>)}
      </View>}
      {enlace('Actualizar mi carrera',cargar)}
    </View>
    <View style={base.tarjeta}><Text accessibilityRole="header" style={base.tituloTarjeta}>Consulta académica</Text>
      {enlace('Mi plan de estudios',()=>setSeccion('plan'),seccion==='plan')}
      {enlace('Mis créditos',()=>setSeccion('creditos'),seccion==='creditos')}
      {enlace('Requisitos de egreso',()=>setSeccion('egreso'),seccion==='egreso')}
      {abrirHistorial&&enlace('Historial de calificaciones y boletas',abrirHistorial)}
      {abrirDocumentos&&enlace('Mis documentos',abrirDocumentos)}
    </View>
    {seccion==='plan'&&<View style={base.tarjeta}>
      <Text accessibilityRole="header" style={base.tituloTarjeta}>{filtro==='TODAS'?'Mi plan de estudios':filtros.find(f=>f.codigo===filtro)?.nombre}</Text>
      <Text style={base.secundario}>Buscar materia</Text>
      <TextInput accessibilityLabel="Buscar materia" value={busqueda}
        onChangeText={texto => { setBusqueda(texto); setPagina(1); }}
        placeholder="Nombre de la materia" placeholderTextColor={colores.gris}
        autoCorrect={false} returnKeyType="search"
        style={{ minHeight:44, padding:12, color:colores.tinta, backgroundColor:colores.superficie, borderWidth:1, borderColor:colores.linea, borderRadius:8, fontSize:16 }} />
      {(periodos.length > 0 || sinPeriodo) && <>
        <Text style={base.secundario}>Filtrar por periodo</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
          {enlace('Todos los periodos',()=>filtrarPeriodo('TODOS'),periodoFiltro==='TODOS')}
          {periodos.map(periodo=><View key={periodo}>{enlace(nombrePeriodo(periodo),()=>filtrarPeriodo(periodo),periodoFiltro===periodo)}</View>)}
          {sinPeriodo&&enlace('Periodo sin confirmar',()=>filtrarPeriodo('SIN_PERIODO'),periodoFiltro==='SIN_PERIODO')}
        </View>
      </>}
      {filtrado&&enlace('Limpiar filtros',limpiarFiltros)}
      <Text accessibilityLiveRegion="polite" style={base.secundario}>{materias.length} de {plan.materias.length} materias</Text>
      {materias.length===0&&<Text style={base.secundario}>{filtrado?'No hay materias que coincidan con los filtros.':'No hay materias disponibles en este plan.'}</Text>}
      {paginaMaterias.map((m, indice)=><View key={m.id} style={{paddingVertical:12,borderBottomWidth:1,borderBottomColor:colores.linea,gap:4}}>
        {(indice===0 || paginaMaterias[indice-1].periodo!==m.periodo)&&<Text accessibilityRole="header" style={[base.tituloTarjeta,{color:colores.enlace,marginBottom:6}]}>{nombrePeriodo(m.periodo)}</Text>}
        <Text style={base.tituloTarjeta}>{m.nombre}</Text>
        <Text style={{color:tono(m.codigoEstado)}}>{m.estado}</Text>
        <Text style={base.secundario}>{m.creditos===null?'Créditos sin confirmar':m.creditos+' créditos'}{m.tipo?' · '+m.tipo.toLowerCase():''}</Text>
        {m.resolucionRegistrada&&<Text style={base.secundario}>Resolución registrada; no concede acreditación por sí sola.</Text>}
      </View>)}
      <Paginador pagina={pagina} total={materias.length} ocupado={ocupado} cambiar={setPagina}/>
    </View>}
    {seccion==='creditos'&&<View style={base.tarjeta}><Text accessibilityRole="header" style={base.tituloTarjeta}>Mis créditos</Text>
      <Text>Créditos de asignaturas del plan: {plan.resumen.creditosPlan??'Sin confirmar'}</Text>
      <Text>Créditos de materias acreditadas: {plan.resumen.creditosAcreditados??'Sin confirmar'}</Text>
      {plan.desglose&&<><Text>Obligatorias acreditadas: {plan.desglose.obligatorias.acreditadas??'Sin confirmar'} / {plan.desglose.obligatorias.total}</Text><Text>Optativas acreditadas: {plan.desglose.optativas.acreditadas??'Sin confirmar'} / {plan.desglose.optativas.total}</Text>{plan.desglose.sinTipo>0&&<Text>Asignaturas sin tipo confirmado: {plan.desglose.sinTipo}</Text>}<Text style={base.secundario}>El mínimo exigido de optativas debe verificarse con el programa autorizado.</Text></>}
      <Text style={base.secundario}>Solo se suman créditos de una revisión vinculada al expediente. Si no existe, los créditos permanecen sin confirmar. No representan por sí solos el requisito de egreso ni incluyen créditos por una resolución sin conciliar.</Text>
    </View>}
    {seccion==='egreso'&&<View style={base.tarjeta}><Text accessibilityRole="header" style={base.tituloTarjeta}>Requisitos de egreso</Text>
      <Text>Avance curricular: {plan.resumen.conclusionCurricular===null?'Por verificar':plan.resumen.conclusionCurricular?'Malla acreditada':'Asignaturas pendientes de acreditar o conciliar'}</Text>
      {!!plan.egresoDocumental?.length&&<><Text style={base.tituloTarjeta}>Documentos del expediente institucional</Text>
        {plan.egresoDocumental.map(d=><View key={d.tipo} style={{paddingVertical:8}}>
          <Text>{d.tipo==='NO_ADEUDO'?'Carta de no adeudo':d.tipo==='SERVICIO_SOCIAL'?'Servicio social':'Conclusión académica'}</Text>
          <Text style={base.secundario}>{d.estado==='DOCUMENTADO'?'Evidencia registrada':d.estado==='SIN_EXPEDIENTE'?'Aún sin expediente de egreso':'Pendiente de documentar'}{d.fecha?' · '+d.fecha.slice(0,10):''}</Text>
        </View>)}</>}
      <Text style={base.secundario}>Los documentos pertenecen al expediente institucional y pueden requerir revalidación. Su aplicabilidad y los requisitos específicos del programa deben confirmarse con Control Escolar. Esta pantalla no acredita elegibilidad para expedir certificados o títulos.</Text>
      {abrirDocumentos&&enlace('Consultar mis documentos',abrirDocumentos)}
    </View>}
    </>}
  </ScrollView>;
}
