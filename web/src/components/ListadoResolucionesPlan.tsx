import { useEffect,useState } from 'react';
import { api,mensajeDeError } from '../api/client';
import { Paginador } from './Paginador';
type Resolucion={id:number;alumnoId:number;materiaId:number;tipo:string;folio:string;fecha:string;procedencia:string;autoridadEmisora:string|null;referenciaDocumental:string|null;estado:string};
export function ListadoResolucionesPlan({ruta,recarga,materias}:{ruta:string;recarga:number;materias:{id:number;nombre:string}[]}){
  const [pagina,setPagina]=useState(1),[datos,setDatos]=useState<Resolucion[]>([]),[total,setTotal]=useState(0),[ocupado,setOcupado]=useState(true),[error,setError]=useState(''),[intento,setIntento]=useState(0);
  useEffect(()=>{
    let vigente=true;setOcupado(true);setError('');setDatos([]);
    api.get<{datos:Resolucion[];total:number}>(ruta+'/resoluciones',{params:{pagina,porPagina:10}}).then(({data})=>{if(vigente){setDatos(data.datos);setTotal(data.total);}}).catch(e=>{if(vigente)setError(mensajeDeError(e));}).finally(()=>{if(vigente)setOcupado(false);});
    return()=>{vigente=false;};
  },[ruta,pagina,recarga,intento]);
  return <section aria-label="Resoluciones del plan"><h3>Resoluciones registradas</h3><p>Su registro conserva evidencia de procedencia; no concede acreditación ni créditos. Los documentos deben verificarse antes de conciliar su representación oficial.</p>
    {ocupado&&<p role="status">Consultando resoluciones…</p>}
    {error&&<p role="alert">{error}<button type="button" onClick={()=>setIntento(n=>n+1)}>Reintentar</button></p>}
    {!ocupado&&!error&&!datos.length&&<p>No hay resoluciones registradas para este plan.</p>}
    {!!datos.length&&<div className="tabla-contenedor"><table className="tabla"><thead><tr><th scope="col">Alumno (ID)</th><th scope="col">Asignatura</th><th scope="col">Resolución</th><th scope="col">Procedencia y autoridad</th><th scope="col">Evidencia</th><th scope="col">Estado</th></tr></thead><tbody>
    {datos.map(r=><tr key={r.id}><td>{r.alumnoId}</td><td>{materias.find(m=>m.id===r.materiaId)?.nombre??'Materia '+r.materiaId}</td><td>{r.tipo} · {r.folio} · {r.fecha}</td><td>{r.procedencia}<br/>{r.autoridadEmisora??'Autoridad sin documentar'}</td><td>{r.referenciaDocumental??'Referencia sin documentar'}</td><td>Pendiente de conciliación</td></tr>)}
    </tbody></table></div>}
    <Paginador total={total} pagina={pagina} porPagina={10} deshabilitado={ocupado} onCambio={setPagina}/>
  </section>;
}
