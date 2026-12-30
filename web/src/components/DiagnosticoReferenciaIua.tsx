import { useEffect, useRef, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { Paginador } from './Paginador';

interface Conteos { carreras: number; asignaturas: number; programas: number; propuestas: number }
interface Programa {
  idCarrera: number; nombre: string; nivel: string; asignaturas: number; relaciones: number;
  contextos: { campus: string | null; plan: string; rvoe: string; plantelId: number | null; nivelId: number | null }[];
  publicacion: { carreraId: number } | null; revision: number | null; materiasPublicadas: number;
  sinRelacion: number[]; sinCampus: number[]; sinMalla: number[]; claveDiferente: number[]; sinDistribuir: number[]; ajenas: number[];
  contextoInconsistente: boolean; clavesDuplicadas: { clave: string; ids: number[] }[];
}
interface Diagnostico {
  lote: string; archivo: string; conteos: Conteos & { publicaciones: number }; referenciaDocumentada: Conteos;
  porPrograma: Programa[];
  candidatos: { criterio: string; coincidencia: string; asignaturas: { idCarrera: number; idAsignatura: number; clave: string; nombre: string }[] }[];
  propuestas: { idCarrera: number; filaCampus: number; rvoe: string; plan: string; estado: string }[];
  faltantesReferencia: unknown[];
}
const etiquetas: { clave: keyof Conteos; nombre: string }[] = [
  { clave: 'carreras', nombre: 'Carreras' }, { clave: 'asignaturas', nombre: 'Asignaturas' },
  { clave: 'programas', nombre: 'Relaciones de programa' }, { clave: 'propuestas', nombre: 'Propuestas pendientes' },
];
const detalle = (ids: number[]) => ids.length ? ids.join(', ') : 'Ninguna';

export function DiagnosticoReferenciaIua({ lote }: { lote: string }) {
  const [resultado, setResultado] = useState<Diagnostico | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [pagina, setPagina] = useState(1);
  const revision = useRef(0);
  useEffect(() => () => { revision.current++; }, []);
  const consultar = async () => {
    const id = ++revision.current;
    setError(''); setResultado(null); setCargando(true); setPagina(1);
    try {
      const { data } = await api.get<Diagnostico>('/academico/referencia-iua/diagnostico', { params: { lote } });
      if (id !== revision.current) return;
      if (data.lote !== lote) throw Error('El informe no corresponde al lote seleccionado');
      setResultado(data);
    } catch (e) { if (id === revision.current) setError(mensajeDeError(e)); }
    finally { if (id === revision.current) setCargando(false); }
  };
  const exportar = () => {
    if (!resultado) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(resultado, null, 2)], { type: 'application/json' }));
    const enlace = document.createElement('a');
    enlace.href = url; enlace.download = 'diagnostico-iua-' + lote + '.json'; enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <section className="panel" aria-label="Diagnóstico de conciliación curricular">
    <h3>Diagnóstico de conciliación</h3>
    <p className="texto-ayuda">Contrasta el lote seleccionado con los conteos documentados y la distribución operativa. Las coincidencias son candidatos a revisión documental, no equivalencias ni autorizaciones.</p>
    <button type="button" disabled={cargando} onClick={() => void consultar()}>{resultado ? 'Actualizar diagnóstico' : 'Generar diagnóstico sin cambios'}</button>
    {cargando && <p role="status">Consultando el lote y las publicaciones…</p>}
    {error && <p role="alert">{error}</p>}
    {resultado && <>
      <p className="texto-ayuda">Archivo: {resultado.archivo} · Lote: {resultado.lote}</p>
      <button type="button" onClick={exportar}>Descargar informe JSON</button>
      <div className="tabla-contenedor"><table className="tabla"><caption>Conteos del lote respecto de la referencia documentada</caption>
        <thead><tr><th scope="col">Registro</th><th scope="col">Cargados</th><th scope="col">Documentados</th><th scope="col">Diferencia</th></tr></thead>
        <tbody>{etiquetas.map(e => <tr key={e.clave}><th scope="row">{e.nombre}</th><td>{resultado.conteos[e.clave]}</td><td>{resultado.referenciaDocumentada[e.clave]}</td><td>{resultado.conteos[e.clave] - resultado.referenciaDocumentada[e.clave]}</td></tr>)}</tbody>
      </table></div>
      <p>Publicaciones operativas: {resultado.conteos.publicaciones}. Relaciones sin referencia: {resultado.faltantesReferencia.length}.</p>
      <h4>Estado por carrera</h4>
      {resultado.porPrograma.length === 0 && <p>No hay carreras en este lote para IUA.</p>}
      {resultado.porPrograma.map(p => <details key={p.idCarrera}>
        <summary>{p.nombre} · ID {p.idCarrera} · {p.relaciones} materias vinculadas · {p.publicacion ? 'Publicada' : 'Sin publicación'}</summary>
        <ul>
          <li>Contextos oficiales: {p.contextos.map(c => [c.campus ?? 'Sin campus', c.plan, c.rvoe, c.plantelId && c.nivelId ? 'Plantel ' + c.plantelId + ', nivel ' + c.nivelId : 'Sin conciliación completa'].join(' / ')).join('; ') || 'Sin relaciones'}</li>
          <li>Asignaturas sin relación: {detalle(p.sinRelacion)}. Sin campus: {detalle(p.sinCampus)}.</li>
          <li>Claves duplicadas en la carrera: {p.clavesDuplicadas.map(c => c.clave + ' (IDs: ' + detalle(c.ids) + ')').join('; ') || 'Ninguna'}</li>
          <li>Contexto inconsistente: {p.contextoInconsistente ? 'Revisar' : 'No detectado'}</li>
          {p.publicacion && <>
            <li>Plan operativo ID {p.publicacion.carreraId}; revisión {p.revision ?? 'sin distribución'}, {p.materiasPublicadas} materias.</li>
            <li>IDs oficiales sin malla: {detalle(p.sinMalla)}. Clave oficial discrepante: {detalle(p.claveDiferente)}.</li>
            <li>IDs oficiales sin distribución activa: {detalle(p.sinDistribuir)}. IDs operativos ajenos: {detalle(p.ajenas)}.</li>
          </>}
        </ul>
      </details>)}
      <h4>Candidatos de materias compartidas ({resultado.candidatos.length})</h4>
      {resultado.candidatos.length === 0 && <p>No se detectaron coincidencias entre carreras con estos criterios.</p>}
      {resultado.candidatos.slice((pagina - 1) * 10, pagina * 10).map(c => <details key={c.criterio + ':' + c.coincidencia}>
        <summary>{c.criterio === 'CLAVE' ? 'Clave' : 'Nombre'}: {c.coincidencia} · {c.asignaturas.length} referencias</summary>
        <ul>{c.asignaturas.map(a => <li key={a.idCarrera + ':' + a.idAsignatura}>Carrera {a.idCarrera} · Asignatura {a.idAsignatura} · {a.clave} · {a.nombre}</li>)}</ul>
      </details>)}
      <Paginador total={resultado.candidatos.length} pagina={pagina} porPagina={10} onCambio={setPagina} etiqueta="Paginación de candidatos" />
      <h4>Propuestas sin autorización acreditada</h4>
      {resultado.propuestas.length === 0 ? <p>Sin propuestas en este lote.</p> : <ul>{resultado.propuestas.map(p => <li key={p.filaCampus + ':' + p.idCarrera}>Campus fila {p.filaCampus} · Carrera {p.idCarrera} · Plan {p.plan} · RVOE de referencia {p.rvoe} · {p.estado}</li>)}</ul>}
    </>}
  </section>;
}
