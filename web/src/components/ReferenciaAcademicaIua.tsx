import { DiagnosticoReferenciaIua } from './DiagnosticoReferenciaIua';
import { PublicacionInstitucionalIua } from './PublicacionInstitucionalIua';
import { CargaInstitucionalIua } from './CargaInstitucionalIua';
import { FormEvent, useEffect, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { Paginador } from './Paginador';

const catalogos = {
  campus: 'Campus', carreras: 'Carreras', asignaturas: 'Asignaturas', rvoe: 'Números de RVOE',
  programas: 'Programas de estudio', oferta_propuesta: 'Ofertas pendientes de validación',
  instituciones: 'Instituciones', catalogos: 'Catálogos oficiales', instrucciones: 'Instrucciones', notas_layout: 'Notas del formato',
};
type Catalogo = keyof typeof catalogos;
type Fila = Record<string, string | number | boolean | null>;
type Pagina = { datos: Fila[]; total: number };
const vacio: Pagina = { datos: [], total: 0 };

export function ReferenciaAcademicaIua({ volver }: { volver: () => void }) {
  const [lotes, setLotes] = useState<Pagina>(vacio);
  const [paginaLote, setPaginaLote] = useState(1);
  const [lote, setLote] = useState('');
  const [tipo, setTipo] = useState<Catalogo>('programas');
  const [buscar, setBuscar] = useState('');
  const [filtro, setFiltro] = useState('');
  const [pagina, setPagina] = useState(1);
  const [resultado, setResultado] = useState<Pagina>(vacio);
  const [errorLote, setErrorLote] = useState('');
  const [error, setError] = useState('');
  const [cargandoLote, setCargandoLote] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let activo = true;
    setCargandoLote(true); setErrorLote('');
    api.get<Pagina>('/academico/referencia-iua/lotes', { params: { pagina: paginaLote, porPagina: 10 } })
      .then(({ data }) => { if (activo) setLotes(data); })
      .catch(err => { if (activo) { setLotes(vacio); setErrorLote(mensajeDeError(err)); } })
      .finally(() => { if (activo) setCargandoLote(false); });
    return () => { activo = false; };
  }, [paginaLote, intento]);
  useEffect(() => {
    if (!lote) return;
    let activo = true;
    setCargando(true); setError(''); setResultado(vacio);
    api.get<Pagina>(`/academico/referencia-iua/${tipo}`, { params: { lote, pagina, porPagina: 10, ...(filtro ? { buscar: filtro } : {}) } })
      .then(({ data }) => { if (activo) setResultado(data); })
      .catch(err => { if (activo) setError(mensajeDeError(err)); })
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, [tipo, lote, pagina, filtro, intento]);
  function aplicar(e: FormEvent) { e.preventDefault(); setFiltro(buscar.trim()); setPagina(1); }
  const columnas = resultado.datos.length ? Object.keys(resultado.datos[0]) : [];
  return <section className="panel" aria-label="Referencia académica oficial">
    <button type="button" onClick={volver}>Volver a catálogos</button>
    <h2>Referencia académica oficial</h2>
    <p className="texto-ayuda">Datos institucionales de referencia. No habilitan inscripciones, calificaciones ni documentos oficiales.</p>
    <CargaInstitucionalIua alCargar={()=>{setPaginaLote(1);setIntento(n=>n+1);}} />
    {cargandoLote && <p role="status">Cargando lotes…</p>}
    {errorLote && <p role="alert">{errorLote}</p>}
    {!cargandoLote && !errorLote && !lotes.total && <p>No hay lotes cargados.</p>}
    <label htmlFor="iua-lote">Lote institucional</label>
    <select id="iua-lote" value={lote} disabled={cargandoLote} onChange={e => { setLote(e.target.value); setPagina(1); }}>
      <option value="">Selecciona un lote</option>
      {lotes.datos.map(f => <option key={String(f.lote)} value={String(f.lote)}>{String(f.archivo)} · {String(f.lote).slice(0, 12)}</option>)}
    </select>
    <Paginador total={lotes.total} pagina={paginaLote} porPagina={10} deshabilitado={cargandoLote} onCambio={n => { setPaginaLote(n); setLote(''); setPagina(1); }} etiqueta="Paginación de lotes" />
    {(errorLote || error) && <button type="button" onClick={() => setIntento(n => n + 1)}>Reintentar</button>}
    {lote && <>
      <DiagnosticoReferenciaIua key={'diagnostico-' + lote} lote={lote} />
      <PublicacionInstitucionalIua key={lote} lote={lote} />
      <label htmlFor="iua-catalogo">Catálogo de referencia</label>
      <select id="iua-catalogo" value={tipo} onChange={e => { setTipo(e.target.value as Catalogo); setPagina(1); setBuscar(''); setFiltro(''); }}>
        {Object.entries(catalogos).map(([clave, nombre]) => <option key={clave} value={clave}>{nombre}</option>)}
      </select>
      <form onSubmit={aplicar}><label htmlFor="iua-buscar">Buscar en el catálogo</label>
        <input id="iua-buscar" maxLength={120} value={buscar} onChange={e => setBuscar(e.target.value)} /><button type="submit">Buscar</button>
      </form>
      {cargando && <p role="status">Cargando catálogo…</p>}
      {error && <p role="alert">{error}</p>}
      {!cargando && !error && !resultado.datos.length && <p>Sin registros para esta consulta.</p>}
      {columnas.length > 0 && <div className="tabla-contenedor"><table className="tabla"><caption>{catalogos[tipo]}</caption><thead><tr>{columnas.map(c => <th scope="col" key={c}>{c.replace(/_/g,' ')}</th>)}</tr></thead>
        <tbody>{resultado.datos.map((f, i) => <tr key={i}>{columnas.map(c => <td key={c}>{f[c] === null || f[c] === '' ? 'Sin dato' : String(f[c])}</td>)}</tr>)}</tbody></table></div>}
      <Paginador total={resultado.total} pagina={pagina} porPagina={10} deshabilitado={cargando} onCambio={setPagina} />
    </>}
  </section>;
}
