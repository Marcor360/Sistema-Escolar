import { useRef,useState } from 'react';
import { api,mensajeDeError } from '../api/client';

export type PreviewDistribucion = {
  plan:{revision:number;duracion:number;modalidad:string;periodicidad:string;fuente:string;materias:{materiaId:number;periodo:number;tipo:string;creditos:number;horas:number;requisitos:number[]}[]};
  catalogo:{id:number;clave:string;nombre:string}[];
  total:number;
};
export function ImportarDistribucion({ruta,deshabilitado,aplicar}:{ruta:string;deshabilitado:boolean;aplicar:(r:PreviewDistribucion)=>void}){
  const [archivo,setArchivo]=useState<File|null>(null),[preview,setPreview]=useState<PreviewDistribucion|null>(null),[ocupado,setOcupado]=useState(false),[error,setError]=useState(''),[mensaje,setMensaje]=useState('');
  const curso=useRef(false);
  async function operar(fn:()=>Promise<void>){if(curso.current)return;curso.current=true;setOcupado(true);setError('');setMensaje('');try{await fn();}catch(e){setError(mensajeDeError(e));}finally{curso.current=false;setOcupado(false);}}
  const bloqueado=ocupado||deshabilitado;
  return <section className="panel" aria-label="Importación de distribución curricular"><h3>Distribución desde Excel</h3>
    <p>Descarga la plantilla de este plan. Completa periodos, tipos, créditos, horas y requisitos conforme al programa autorizado. Cero debe indicarse expresamente. La validación no guarda cambios; después podrás revisar y guardar la distribución.</p>
    <button type="button" disabled={bloqueado} onClick={()=>void operar(async()=>{const {data}=await api.get<Blob>(ruta+'/distribucion/plantilla',{responseType:'blob'});const url=URL.createObjectURL(data);const a=document.createElement('a');a.href=url;a.download='distribucion-plan.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);})}>Descargar plantilla</button>
    <label>Archivo XLSX<input type="file" accept=".xlsx" disabled={bloqueado} onChange={e=>{setArchivo(e.target.files?.[0]??null);setPreview(null);setError('');setMensaje('');}}/></label>
    <button type="button" disabled={!archivo||bloqueado} onClick={()=>void operar(async()=>{setPreview(null);const f=new FormData();if(archivo)f.append('archivo',archivo);const {data}=await api.post<PreviewDistribucion>(ruta+'/distribucion/preview',f);setPreview(data);})}>Validar distribución</button>
    {ocupado&&<p role="status">Procesando archivo…</p>}{error&&<p role="alert">{error}</p>}{mensaje&&<p role="status">{mensaje}</p>}
    {preview&&<div><p>{preview.total} materias válidas · revisión {preview.plan.revision} · {preview.plan.duracion} periodos · {preview.plan.periodicidad}</p>
      <p>Esta acción sustituye únicamente el borrador visible del formulario. Los datos guardados no se modifican hasta que confirmes Guardar distribución.</p>
      <button type="button" disabled={bloqueado} onClick={()=>{aplicar(preview);setPreview(null);setMensaje('Distribución cargada en el formulario. Revisa todos los datos antes de guardar.');}}>Aplicar al formulario</button>
    </div>}
  </section>;
}
