import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, mensajeDeError } from '../api/client';
import { Paginador } from './Paginador';
import { useAuth } from '../auth/AuthContext';
type Resolucion = { id:number; alumnoId:number; materiaId:number; tipo:string; folio:string; fecha:string; procedencia:string; autoridadEmisora:string|null; referenciaDocumental:string|null; estado:string; usuarioId:number;
  revisionDocumental?:'VALIDADA'|'OBSERVADA'|null; revisionNumero?:number; revisionFecha?:string|null; revisionUsuarioId?:number|null; revisionEvidencia?:string|null };
export function ListadoResolucionesPlan({ruta,recarga,materias}:{ruta:string;recarga:number;materias:{id:number;nombre:string}[]}) {
  const {sesion,tieneRol}=useAuth();
  const [pagina,setPagina]=useState(1),[datos,setDatos]=useState<Resolucion[]>([]),[total,setTotal]=useState(0),[ocupado,setOcupado]=useState(true),[error,setError]=useState(''),[intento,setIntento]=useState(0);
  const [seleccion,setSeleccion]=useState<Resolucion|null>(null),[evidencia,setEvidencia]=useState(''),[estado,setEstado]=useState<'VALIDADA'|'OBSERVADA'>('OBSERVADA');
  const [guardando,setGuardando]=useState(false),[mensaje,setMensaje]=useState('');
  const escritura=useRef(false);
  useEffect(()=>{
    let vigente=true;setOcupado(true);setError('');setDatos([]);setSeleccion(null);
    api.get<{datos:Resolucion[];total:number}>(ruta+'/resoluciones',{params:{pagina,porPagina:10}}).then(({data})=>{if(vigente){setDatos(data.datos);setTotal(data.total);}}).catch(e=>{if(vigente)setError(mensajeDeError(e));}).finally(()=>{if(vigente)setOcupado(false);});
    return()=>{vigente=false;};
  },[ruta,pagina,recarga,intento]);
  async function revisar(e:FormEvent) {
    e.preventDefault();
    if (!seleccion || typeof seleccion.revisionNumero!=='number' || escritura.current) return;
    if (evidencia.trim().length<8) { setError('Indica la referencia de revisión, sin datos personales.'); return; }
    escritura.current=true;setGuardando(true);setError('');setMensaje('');
    try {
      await api.patch(ruta+'/resoluciones/'+seleccion.id+'/revision',{revision:seleccion.revisionNumero,estado,evidencia:evidencia.trim()});
      setSeleccion(null);setEvidencia('');setMensaje('Revisión documental registrada. No modifica calificaciones ni créditos.');setIntento(n=>n+1);
    } catch(e) {setError(mensajeDeError(e));}
    finally {escritura.current=false;setGuardando(false);}
  }
  return <section aria-label="Resoluciones del plan">
    <h3>Resoluciones registradas</h3><p>La revisión documental independiente conserva evidencia. La conciliación académica requiere autorización adicional; no concede créditos ni modifica calificaciones.</p>
    {ocupado&&<p role="status">Consultando resoluciones…</p>}
    {error&&<p role="alert">{error}<button type="button" disabled={guardando} onClick={()=>setIntento(n=>n+1)}>Reintentar consulta</button></p>}
    {mensaje&&<p role="status">{mensaje}</p>}
    {!ocupado&&!error&&!datos.length&&<p>No hay resoluciones registradas para este plan.</p>}
    {!!datos.length&&<div className="tabla-contenedor"><table className="tabla"><thead><tr><th scope="col">Alumno (ID)</th><th scope="col">Asignatura</th><th scope="col">Resolución</th><th scope="col">Procedencia y autoridad</th><th scope="col">Evidencia</th><th scope="col">Revisión documental</th><th scope="col">Estado académico</th></tr></thead><tbody>
      {datos.map(r=><tr key={r.id}><td>{r.alumnoId}</td><td>{materias.find(m=>m.id===r.materiaId)?.nombre??'Materia '+r.materiaId}</td><td>{r.tipo} · {r.folio} · {r.fecha}</td><td>{r.procedencia}<br/>{r.autoridadEmisora??'Autoridad sin documentar'}</td><td>{r.referenciaDocumental??'Referencia sin documentar'}</td>
      <td>{r.revisionDocumental==='VALIDADA'?'Validada':r.revisionDocumental==='OBSERVADA'?'Observada':'Pendiente'}
        {r.revisionFecha&&<p>{new Date(r.revisionFecha).toLocaleDateString('es-MX')} · Revisor {r.revisionUsuarioId}</p>}
        {r.revisionEvidencia&&<p>{r.revisionEvidencia}</p>}
        {sesion&&tieneRol('ADMINISTRATIVO','DIRECTOR')&&sesion.sub!==r.usuarioId&&typeof r.revisionNumero==='number'&&<button type="button" disabled={guardando} onClick={()=>{setSeleccion(r);setEstado('OBSERVADA');setEvidencia('');setError('');}}>Revisar {r.folio}</button>}
      </td><td>Pendiente de conciliación</td></tr>)}
    </tbody></table></div>}
    <Paginador total={total} pagina={pagina} porPagina={10} deshabilitado={ocupado||guardando} onCambio={n=>{setSeleccion(null);setPagina(n);}}/>
    {seleccion&&<form onSubmit={revisar}><fieldset disabled={guardando}><legend>Revisar resolución {seleccion.folio}</legend>
      <label>Resultado documental<select value={estado} onChange={e=>setEstado(e.target.value==='VALIDADA'?'VALIDADA':'OBSERVADA')}><option value="OBSERVADA">Observada</option><option value="VALIDADA">Validada documentalmente</option></select></label>
      <label>Referencia verificable de la revisión<input required minLength={8} maxLength={300} value={evidencia} onChange={e=>setEvidencia(e.target.value)}/></label>
      <p>No ingreses datos personales. Esta acción no acredita materias.</p>
      <button type="submit">{guardando?'Guardando…':'Registrar revisión'}</button><button type="button" onClick={()=>setSeleccion(null)}>Cancelar</button>
    </fieldset></form>}
  </section>;
}
