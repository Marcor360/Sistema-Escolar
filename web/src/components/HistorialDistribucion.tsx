import { useEffect, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { Paginador } from './Paginador';

type Revision = { revision: number; duracion: number; modalidad: string; periodicidad: string; fuente: string; usuarioId: number | null; fecha: string | null };
type Detalle = Revision & { materias: { materiaId: number; periodo: number; tipo: string; creditos: number; horas: number; requisitos: number[] }[] };

export function HistorialDistribucion({ ruta, revisionActual, catalogo }: { ruta: string; revisionActual: number; catalogo: { id: number; nombre: string }[] }) {
  const [pagina, setPagina] = useState(1), [total, setTotal] = useState(0), [datos, setDatos] = useState<Revision[]>([]);
  const [ocupado, setOcupado] = useState(true), [error, setError] = useState(''), [intento, setIntento] = useState(0);
  const [seleccion, setSeleccion] = useState<number | null>(null), [detalle, setDetalle] = useState<Detalle | null>(null);
  const [errorDetalle, setErrorDetalle] = useState(''), [paginaMaterias, setPaginaMaterias] = useState(1), [intentoDetalle, setIntentoDetalle] = useState(0);
  useEffect(() => {
    let vigente = true;
    setOcupado(true); setError(''); setDatos([]);
    api.get<{ datos: Revision[]; total: number }>(ruta + '/historial', { params: { pagina, porPagina: 10 } })
      .then(({ data }) => { if (vigente) { setDatos(data.datos); setTotal(data.total); } })
      .catch(e => { if (vigente) setError(mensajeDeError(e)); })
      .finally(() => { if (vigente) setOcupado(false); });
    return () => { vigente = false; };
  }, [ruta, pagina, revisionActual, intento]);
  useEffect(() => {
    let vigente = true;
    setDetalle(null); setErrorDetalle(''); setPaginaMaterias(1);
    if (seleccion !== null) api.get<Detalle>(ruta + '/historial/' + seleccion)
      .then(({ data }) => { if (vigente) setDetalle(data); })
      .catch(e => { if (vigente) setErrorDetalle(mensajeDeError(e)); });
    return () => { vigente = false; };
  }, [ruta, seleccion, intentoDetalle]);
  const nombre = new Map(catalogo.map(m => [m.id, m.nombre]));
  return <section aria-label="Historial curricular">
    <h2>Historial de distribución</h2>
    <p>Consulta de solo lectura. Las copias iniciales conservadas por migración pueden no tener autor o fecha; no se recuperan revisiones anteriores inexistentes.</p>
    {ocupado && <p role="status">Consultando revisiones…</p>}
    {error && <p role="alert">{error} <button type="button" onClick={() => setIntento(n => n + 1)}>Reintentar</button></p>}
    {!ocupado && !error && !datos.length && <p>No hay revisiones conservadas.</p>}
    {!!datos.length && <div className="tabla-contenedor"><table className="tabla">
      <thead><tr><th scope="col">Revisión</th><th scope="col">Fuente</th><th scope="col">Fecha</th><th scope="col">Responsable</th><th scope="col">Detalle</th></tr></thead>
      <tbody>{datos.map(f => <tr key={f.revision}><th scope="row">{f.revision}{f.revision === revisionActual ? ' · Vigente' : ''}</th><td>{f.fuente}</td><td>{f.fecha ? new Date(f.fecha).toLocaleString('es-MX') : 'Sin registro original'}</td><td>{f.usuarioId ?? 'Sin registro original'}</td><td><button type="button" aria-pressed={seleccion === f.revision} onClick={() => setSeleccion(seleccion === f.revision ? null : f.revision)}>Ver revisión {f.revision}</button></td></tr>)}</tbody>
    </table></div>}
    {total > 0 && <Paginador etiqueta="Paginación de revisiones" total={total} pagina={pagina} porPagina={10} deshabilitado={ocupado} onCambio={n => { setSeleccion(null); setPagina(n); }} />}
    {seleccion !== null && !detalle && !errorDetalle && <p role="status">Consultando materias de la revisión…</p>}
    {errorDetalle && <p role="alert">{errorDetalle} <button type="button" onClick={() => setIntentoDetalle(n => n + 1)}>Reintentar detalle</button></p>}
    {detalle && <section aria-label={'Detalle de revisión ' + detalle.revision}>
      <h3>Revisión {detalle.revision}</h3><p>{detalle.modalidad} · {detalle.periodicidad} · {detalle.duracion} periodos</p>
      <p>Los nombres de materias son referencias del catálogo actual; la copia conserva sus identificadores y distribución original.</p>
      {!detalle.materias.length ? <p>Sin materias en esta revisión.</p> : <>
        <div className="tabla-contenedor"><table className="tabla"><thead><tr><th scope="col">Materia</th><th scope="col">Periodo</th><th scope="col">Tipo</th><th scope="col">Créditos</th><th scope="col">Horas</th><th scope="col">Requisitos (ID)</th></tr></thead>
        <tbody>{detalle.materias.slice((paginaMaterias - 1) * 20, paginaMaterias * 20).map(m => <tr key={m.materiaId}><th scope="row">{nombre.get(m.materiaId) ?? 'Materia ID ' + m.materiaId}</th><td>{m.periodo}</td><td>{m.tipo}</td><td>{m.creditos}</td><td>{m.horas}</td><td>{m.requisitos.join(', ') || 'Ninguno'}</td></tr>)}</tbody></table></div>
        <Paginador etiqueta="Paginación de materias históricas" total={detalle.materias.length} pagina={paginaMaterias} porPagina={20} onCambio={setPaginaMaterias} />
      </>}
    </section>}
  </section>;
}
