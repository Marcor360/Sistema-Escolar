import { useEffect, useState } from 'react';
import { api, mensajeDeError } from '../../api/client';
import { Paginador } from '../../components/Paginador';
import { SelectorBuscable } from '../../components/SelectorBuscable';
type Fila={materia_id:number;clave_oficial:string;nombre:string;estado:string;intentos:number;resultado:number|null};
type Avance={regla:{no_rvoe:string;minima:number;maxima:number;aprobatoria:number};total:number;acreditadas:number;datos:Fila[]};
const estados:Record<string,string>={ACREDITADA:'Acreditada',NO_ACREDITADA:'No acreditada',NO_CURSADA:'No cursada',PENDIENTE:'Pendiente',POR_CONCILIAR:'Por conciliar'};
export function AvanceCurricularIua({alumnoId}:{alumnoId:number}){
  const [abierto,setAbierto]=useState(false),[plan,setPlan]=useState(''),[pagina,setPagina]=useState(1),[avance,setAvance]=useState<Avance|null>(null),[cargando,setCargando]=useState(false),[error,setError]=useState(''),[intento,setIntento]=useState(0);
  useEffect(()=>{if(!abierto||!plan){setAvance(null);return;}let activo=true;setCargando(true);setError('');setAvance(null);
    api.get<Avance>(`/academico/curricular/alumnos/${alumnoId}/planes/${plan}`,{params:{pagina,porPagina:10}}).then(({data})=>{if(activo)setAvance(data);}).catch(e=>{if(activo)setError(mensajeDeError(e));}).finally(()=>{if(activo)setCargando(false);});
    return()=>{activo=false;};},[abierto,alumnoId,plan,pagina,intento]);
  return <section className="panel" aria-label="Avance curricular oficial">
    <button type="button" onClick={()=>setAbierto(a=>!a)} aria-expanded={abierto}>{abierto?'Cerrar avance curricular':'Consultar avance curricular IUA'}</button>
    {abierto&&<><p>Consulta la malla completa y sus resultados definitivos por RVOE. Los programas no publicados permanecen en el historial ordinario.</p>
      <SelectorBuscable<{id:number;nombre:string;version:string}> ruta={`/academico/curricular/alumnos/${alumnoId}/planes`} etiqueta="Plan del alumno" valor={plan} cambiar={p=>{setPlan(p);setPagina(1);}} texto={p=>p.nombre+' · '+p.version} requerido={false}/>
      {cargando&&<p role="status">Consultando avance…</p>}{error&&<p role="alert">{error}<button type="button" onClick={()=>setIntento(n=>n+1)}>Reintentar</button></p>}
      {avance&&<><p role="status">RVOE {avance.regla.no_rvoe}: {avance.acreditadas} de {avance.total} materias acreditadas. Escala {avance.regla.minima}–{avance.regla.maxima}; mínima aprobatoria {avance.regla.aprobatoria}.</p>
      <div className="tabla-contenedor"><table className="tabla"><thead><tr><th scope="col">Clave oficial</th><th scope="col">Materia</th><th scope="col">Estado</th><th scope="col">Resultado acreditado</th><th scope="col">Intentos</th></tr></thead>
      <tbody>{avance.datos.map(f=><tr key={f.materia_id}><td>{f.clave_oficial}</td><td>{f.nombre}</td><td>{estados[f.estado]??f.estado}</td><td>{f.resultado??'Sin resultado acreditado'}</td><td>{f.intentos}</td></tr>)}</tbody></table></div>
      <Paginador total={avance.total} pagina={pagina} porPagina={10} deshabilitado={cargando} onCambio={setPagina}/></>}
    </>}
  </section>;
}
