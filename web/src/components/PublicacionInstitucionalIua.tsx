import { useEffect, useRef, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { Paginador } from './Paginador';
import { SelectorBuscable } from './SelectorBuscable';
type Oferta={id_carrera:number;carrera:string;clave_carrera:string|null;id_nivel:string;nivel:string;fila_campus:number|null;campus:string|null;clave_campus:string|null;no_rvoe:string;clave_plan:string;materias:number;plantel_id:number|null;nivel_id:number|null;carrera_id:number|null};
type Pagina={datos:Oferta[];total:number};
export function PublicacionInstitucionalIua({lote}:{lote:string}){
  const [pagina,setPagina]=useState(1),[resultado,setResultado]=useState<Pagina>({datos:[],total:0}),[seleccion,setSeleccion]=useState<Oferta|null>(null),[intento,setIntento]=useState(0),[cargando,setCargando]=useState(true),[ocupado,setOcupado]=useState(false),[error,setError]=useState(''),[mensaje,setMensaje]=useState('');
  const [plantel,setPlantel]=useState(''),[nivel,setNivel]=useState(''),[evidencia,setEvidencia]=useState(''),[autorizacion,setAutorizacion]=useState(''),[confirmado,setConfirmado]=useState(false);
  const curso=useRef(false);
  useEffect(()=>{let activo=true;setCargando(true);setError('');api.get<Pagina>('/academico/referencia-iua/ofertas',{params:{lote,pagina,porPagina:10}}).then(({data})=>{if(activo)setResultado(data);}).catch(e=>{if(activo){setResultado({datos:[],total:0});setError(mensajeDeError(e));}}).finally(()=>{if(activo)setCargando(false);});return()=>{activo=false;};},[lote,pagina,intento]);
  function elegir(o:Oferta){setSeleccion(o);setPlantel(o.plantel_id?String(o.plantel_id):'');setNivel(o.nivel_id?String(o.nivel_id):'');setEvidencia('');setAutorizacion('');setConfirmado(false);setError('');setMensaje('');}
  async function operar(fn:()=>Promise<void>){if(curso.current)return;curso.current=true;setOcupado(true);setError('');setMensaje('');try{await fn();}catch(e){setError(mensajeDeError(e));}finally{curso.current=false;setOcupado(false);}}
  return <section className="panel" aria-label="Conciliación y publicación"><h3>Conciliación y publicación de carreras</h3><p>Elige un programa original, comprueba su campus y nivel y vincula los catálogos existentes. La autorización del RVOE es una verificación independiente. Las propuestas y los programas sin campus no se publican aquí.</p>
  {cargando&&<p role="status">Cargando ofertas…</p>}{error&&<p role="alert">{error}<button type="button" disabled={ocupado} onClick={()=>setIntento(n=>n+1)}>Reintentar consulta</button></p>}{mensaje&&<p role="status">{mensaje}</p>}
  {!cargando&&!resultado.total&&!error&&<p>Sin ofertas en este lote.</p>}
  <div className="tabla-contenedor"><table className="tabla"><thead><tr><th scope="col">Carrera / plan</th><th scope="col">Campus / RVOE</th><th scope="col">Materias</th><th scope="col">Estado</th><th scope="col">Acción</th></tr></thead><tbody>{resultado.datos.map(o=><tr key={o.id_carrera}><td>{o.carrera} · {o.clave_plan}<br />{o.nivel}</td><td>{o.campus??'Sin campus'} · {o.no_rvoe}</td><td>{o.materias}</td><td>{o.carrera_id?'Publicado':!o.fila_campus?'Pendiente de sede':o.nivel_id?'Conciliado':'Sin conciliar'}</td><td><button type="button" disabled={ocupado||!!o.carrera_id||!o.fila_campus||!o.clave_carrera} onClick={()=>elegir(o)}>Revisar {o.carrera}</button></td></tr>)}</tbody></table></div>
  <Paginador total={resultado.total} pagina={pagina} porPagina={10} deshabilitado={ocupado||cargando} onCambio={p=>{setPagina(p);setSeleccion(null);}} />
  {seleccion&&<><h4>{seleccion.carrera} · {seleccion.clave_plan}</h4><p>Campus oficial: {seleccion.campus} ({seleccion.clave_campus}). Nivel: {seleccion.nivel} ({seleccion.id_nivel}). RVOE: {seleccion.no_rvoe}.</p>
  <fieldset disabled={ocupado}><legend>Correspondencia operativa</legend>
  <SelectorBuscable<{id:number;nombre:string;clave:string}> ruta="/planteles/listado" etiqueta="Plantel operativo" valor={plantel} cambiar={p=>{setPlantel(p);setNivel('');setConfirmado(false);}} texto={p=>p.nombre+' · '+p.clave} deshabilitado={!!seleccion.plantel_id}/>
  {plantel&&<SelectorBuscable<{id:number;nombre:string;clave:string}> key={plantel} ruta="/academico/catalogos/niveles" etiqueta="Nivel operativo" valor={nivel} cambiar={n=>{setNivel(n);setConfirmado(false);}} texto={n=>n.nombre+' · '+n.clave} filtros={{plantelId:plantel}} deshabilitado={!!seleccion.nivel_id}/>}
  {!seleccion.nivel_id&&<><label htmlFor="iua-evidencia-vinculo">Referencia documental de correspondencia</label><input id="iua-evidencia-vinculo" maxLength={300} value={evidencia} onChange={e=>setEvidencia(e.target.value)}/>
  <button type="button" disabled={!plantel||!nivel||evidencia.trim().length<8||!seleccion.fila_campus} onClick={()=>void operar(async()=>{await api.post('/academico/referencia-iua/conciliar',{lote,filaCampus:seleccion.fila_campus,idNivel:seleccion.id_nivel,plantelId:Number(plantel),nivelId:Number(nivel),evidencia,confirmado:true});setSeleccion({...seleccion,plantel_id:Number(plantel),nivel_id:Number(nivel)});setMensaje('Correspondencia guardada. Revisa la autorización del RVOE antes de publicar.');setIntento(n=>n+1);})}>Confirmar correspondencia</button></>}
  </fieldset>
  {seleccion.nivel_id&&<fieldset disabled={ocupado}><legend>Publicación autorizada</legend><p>Se crearán {seleccion.materias} vínculos curriculares. Los créditos y periodos faltantes no se deducen. No se crean grupos ni se inscribe a nadie.</p>
  <label htmlFor="iua-evidencia-rvoe">Referencia de la autorización del RVOE para este campus</label><input id="iua-evidencia-rvoe" value={autorizacion} maxLength={300} onChange={e=>{setAutorizacion(e.target.value);setConfirmado(false);}}/>
  <label><input type="checkbox" checked={confirmado} onChange={e=>setConfirmado(e.target.checked)}/> Revisé todas las filas del programa, sus notas de origen y el reconocimiento aplicable a esta sede.</label>
  <button type="button" disabled={!confirmado||autorizacion.trim().length<8} onClick={()=>void operar(async()=>{const {data}=await api.post<{carreraId:number;materias:number;yaPublicado:boolean}>('/academico/referencia-iua/publicar',{lote,idCarrera:seleccion.id_carrera,plantelId:Number(plantel),nivelId:Number(nivel),evidencia:autorizacion,confirmado:true});setMensaje(data.yaPublicado?'El programa ya estaba publicado.':'Programa publicado con '+data.materias+' materias.');setSeleccion(null);setIntento(n=>n+1);})}>Publicar programa</button>
  </fieldset>}
  <button type="button" disabled={ocupado} onClick={()=>setSeleccion(null)}>Cerrar revisión</button></>}
  </section>;
}
