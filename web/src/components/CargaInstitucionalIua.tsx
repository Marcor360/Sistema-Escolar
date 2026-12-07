import { useRef, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
type Resumen = {lote:string;vence:number;token:string;conteos:Record<string,number>;total:number;relacionesPropuestas:number;programasSinCampus:number;yaCargado?:boolean};
export function CargaInstitucionalIua({alCargar}:{alCargar:()=>void}){
  const [archivo,setArchivo]=useState<File|null>(null),[preview,setPreview]=useState<Resumen|null>(null),[ocupado,setOcupado]=useState(false),[error,setError]=useState(''),[mensaje,setMensaje]=useState(''),[confirmado,setConfirmado]=useState(false);
  const enCurso=useRef(false);
  async function operar(fn:()=>Promise<void>){if(enCurso.current)return;enCurso.current=true;setOcupado(true);setError('');setMensaje('');try{await fn();}catch(e){setError(mensajeDeError(e));}finally{enCurso.current=false;setOcupado(false);}}
  function formulario(){const data=new FormData();if(archivo)data.append('archivo',archivo);return data;}
  return <section className="panel" aria-label="Carga institucional Excel"><h3>Carga institucional Excel</h3>
    <p>Descarga la plantilla de diez hojas. La carga conserva la referencia; no publica carreras ni acredita RVOE. No incluyas CURP ni fórmulas.</p>
    <button type="button" disabled={ocupado} onClick={()=>void operar(async()=>{const {data}=await api.get<Blob>('/importaciones/iua/plantilla',{responseType:'blob'});const url=URL.createObjectURL(data);const a=document.createElement('a');a.href=url;a.download='plantilla_iua.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);})}>Descargar plantilla</button>
    <label htmlFor="iua-archivo">Archivo institucional (.xlsx, máximo 5 MB)</label>
    <input id="iua-archivo" type="file" accept=".xlsx" disabled={ocupado} onChange={e=>{setArchivo(e.target.files?.[0]??null);setPreview(null);setConfirmado(false);setError('');setMensaje('');}} />
    <button type="button" disabled={!archivo||ocupado} onClick={()=>void operar(async()=>{setPreview(null);setConfirmado(false);const {data}=await api.post<Resumen>('/importaciones/iua/preview',formulario());setPreview(data);})}>Validar archivo</button>
    {ocupado&&<p role="status">Procesando…</p>}{error&&<p role="alert">{error}</p>}{mensaje&&<p role="status">{mensaje}</p>}
    {preview&&<><h4>Previsualización: {preview.total} registros</h4><div className="tabla-contenedor"><table className="tabla"><thead><tr><th scope="col">Hoja</th><th scope="col">Registros</th></tr></thead><tbody>{Object.entries(preview.conteos).map(([k,n])=><tr key={k}><td>{k}</td><td>{n}</td></tr>)}</tbody></table></div>
    <p>Relaciones propuestas: {preview.relacionesPropuestas}. Relaciones sin campus: {preview.programasSinCampus}.</p>
    <label><input type="checkbox" checked={confirmado} disabled={ocupado} onChange={e=>setConfirmado(e.target.checked)}/> Confirmo la carga de referencia de este archivo.</label>
    <button type="button" disabled={!confirmado||ocupado||!archivo} onClick={()=>void operar(async()=>{const data=formulario();data.append('lote',preview.lote);data.append('vence',String(preview.vence));data.append('token',preview.token);data.append('confirmado','true');const r=await api.post<Resumen>('/importaciones/iua/confirmar',data,{timeout:120000});setMensaje(r.data.yaCargado?'El lote ya estaba cargado.':'Lote cargado correctamente.');setPreview(null);setConfirmado(false);alCargar();})}>Confirmar carga</button></>}
  </section>;
}
