import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, mensajeDeError } from '../api/client';
import { SelectorBuscable } from './SelectorBuscable';

type Vinculo = { revision: number; evidencia: string; fecha: string; usuarioId: number };
export function VinculacionCurricular({ ruta, plantelId }: { ruta: string; plantelId: number }) {
  const [alumno,setAlumno]=useState(''),[vinculo,setVinculo]=useState<Vinculo|null>(null),[listo,setListo]=useState(false);
  const [revision,setRevision]=useState(''),[evidencia,setEvidencia]=useState(''),[error,setError]=useState(''),[mensaje,setMensaje]=useState('');
  const [ocupado,setOcupado]=useState(false),[intento,setIntento]=useState(0);
  const escritura=useRef(false);
  useEffect(()=>{
    let vigente=true;setListo(false);setVinculo(null);setError('');setMensaje('');
    if(alumno) api.get<{vinculacion:Vinculo|null}>(ruta+'/alumnos/'+alumno+'/revision')
      .then(({data})=>{if(vigente){setVinculo(data.vinculacion);setListo(true);}})
      .catch(e=>{if(vigente)setError(mensajeDeError(e));});
    return()=>{vigente=false;};
  },[ruta,alumno,intento]);
  async function guardar(e:FormEvent){
    e.preventDefault();if(!alumno||!listo||vinculo||escritura.current)return;
    if(!Number.isSafeInteger(Number(revision))||Number(revision)<1||evidencia.trim().length<8){setError('Indica una revisión válida y la referencia documental.');return;}
    escritura.current=true;setOcupado(true);setError('');
    try{const {data}=await api.post<Vinculo>(ruta+'/alumnos/'+alumno+'/revision',{revision:Number(revision),evidencia:evidencia.trim()});setVinculo(data);setMensaje('Revisión vinculada al expediente.');}
    catch(e){setError(mensajeDeError(e));}
    finally{escritura.current=false;setOcupado(false);}
  }
  return <section aria-label="Vincular revisión curricular">
    <h3>Revisión curricular del expediente</h3><p>Consulta el historial de distribución del plan y verifica la autorización institucional antes de vincular. No cambia notas, inscripciones ni cargos. No puede sustituirse desde este formulario.</p>
    <fieldset disabled={ocupado}><SelectorBuscable<{id:number;matricula:string}> ruta="/alumnos" etiqueta="Alumno" valor={alumno} cambiar={v=>{setAlumno(v);setRevision('');setEvidencia('');setListo(false);setVinculo(null);}} filtros={{plantelId}} texto={a=>a.matricula}/></fieldset>
    {!!alumno&&!listo&&!error&&<p role="status">Consultando expediente…</p>}
    {error&&<p role="alert">{error} {!listo&&<button type="button" onClick={()=>setIntento(n=>n+1)}>Reintentar</button>}</p>}
    {mensaje&&<p role="status">{mensaje}</p>}
    {listo&&vinculo&&<p>Revisión vinculada: {vinculo.revision} · {vinculo.evidencia} · {new Date(vinculo.fecha).toLocaleDateString('es-MX')}</p>}
    {listo&&!vinculo&&<form onSubmit={guardar}><fieldset disabled={ocupado}><legend>Expediente sin revisión vinculada</legend>
      <label>Número de revisión conservada<input type="number" min={1} step={1} required value={revision} onChange={e=>setRevision(e.target.value)}/></label>
      <label>Referencia de autorización (sin datos personales)<input required minLength={8} maxLength={300} value={evidencia} onChange={e=>setEvidencia(e.target.value)}/></label>
      <label><input type="checkbox" required/> Confirmo que la revisión corresponde al expediente autorizado.</label>
      <button type="submit">{ocupado?'Guardando…':'Vincular revisión'}</button>
    </fieldset></form>}
  </section>;
}
