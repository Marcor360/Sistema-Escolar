import { useEffect, useId, useRef, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { fechaHora } from '../utils/formato';

type Estado = 'TODAS' | 'NO_LEIDAS' | 'LEIDAS';
interface Notificacion {
  id: number; titulo: string; mensaje: string; tipo: string; leida: boolean; createdAt: string;
}
interface Bandeja { datos: Notificacion[]; total: number; pagina: number; porPagina: number; noLeidas: number }
const POR_PAGINA = 10;
const etiquetas: Record<string, string> = { GENERAL: 'General', ACADEMICA: 'Académico', FINANCIERA: 'Financiero' };

/** Historial privado de avisos; las acciones académicas siguen en el centro de pendientes. */
export function Campana() {
  const [bandeja, setBandeja] = useState<Bandeja | null>(null);
  const [abierta, setAbierta] = useState(false);
  const [estado, setEstado] = useState<Estado>('TODAS');
  const [tipo, setTipo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [revision, setRevision] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [marcando, setMarcando] = useState<number | null>(null);
  const [error, setError] = useState('');
  const contenedor = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const recargar = () => setRevision(n => n + 1);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    api.get<Bandeja>('/notificaciones/mias/listado', { params: { estado, ...(tipo ? { tipo } : {}), pagina, porPagina: POR_PAGINA } })
      .then(({ data }) => {
        if (!vigente) return;
        if (!Array.isArray(data.datos)) throw Error('No se pudo consultar el historial de avisos');
        if (pagina > 1 && (pagina - 1) * POR_PAGINA >= data.total) { setPagina(1); return; }
        setBandeja(data);
      })
      .catch(err => { if (vigente) setError(mensajeDeError(err)); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [estado, tipo, pagina, revision]);

  useEffect(() => {
    const alClic = (e: MouseEvent) => {
      if (contenedor.current && !contenedor.current.contains(e.target as Node)) setAbierta(false);
    };
    document.addEventListener('mousedown', alClic);
    return () => document.removeEventListener('mousedown', alClic);
  }, []);

  const noLeidas = bandeja?.noLeidas ?? 0;
  const leer = async (notificacion: Notificacion) => {
    if (notificacion.leida || marcando !== null || cargando) return;
    setMarcando(notificacion.id);
    setError('');
    try {
      await api.patch(`/notificaciones/${notificacion.id}/leer`);
      recargar();
    } catch (err) { setError(mensajeDeError(err)); }
    finally { setMarcando(null); }
  };
  const bloqueado = cargando || marcando !== null;
  return (
    <div className="campana" ref={contenedor} onKeyDown={e => { if (e.key === 'Escape' && abierta) { setAbierta(false); boton.current?.focus(); } }}>
      <button ref={boton} type="button" className="campana-boton" aria-expanded={abierta} aria-controls={abierta ? panelId : undefined}
        onClick={() => { setAbierta(!abierta); if (!abierta) recargar(); }}
        aria-label={`Notificaciones${noLeidas > 0 ? `: ${noLeidas} sin leer` : ''}`}>
        🔔{noLeidas > 0 && <span aria-hidden="true" className="campana-conteo">{noLeidas > 99 ? '99+' : noLeidas}</span>}
      </button>
      {abierta && (
        <section id={panelId} aria-label="Avisos informativos" className="campana-panel">
          <p className="campana-titulo">Avisos informativos</p>
          <div className="campana-filtros">
            <p>Marcar como leído no resuelve tareas, cargos ni trámites. Revisa el centro de pendientes.</p>
            <label>Estado<select value={estado} disabled={marcando !== null} onChange={e => { setEstado(e.target.value as Estado); setPagina(1); }}>
              <option value="TODAS">Todos</option><option value="NO_LEIDAS">Sin leer</option><option value="LEIDAS">Leídos</option>
            </select></label>
            <label>Tipo<select value={tipo} disabled={marcando !== null} onChange={e => { setTipo(e.target.value); setPagina(1); }}>
              <option value="">Todos los tipos</option>{Object.entries(etiquetas).map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
            </select></label>
          </div>
          {error && <p className="mensaje-error" role="alert">{error} <button type="button" className="boton secundario chico" onClick={recargar}>Reintentar</button></p>}
          {cargando && <p role="status" className="campana-vacia">Consultando avisos…</p>}
          {!cargando && !error && bandeja?.datos.length === 0 && <p className="campana-vacia">No hay avisos con estos filtros.</p>}
          {!cargando && bandeja && !error && <>
            {bandeja.datos.map(n => (
              <div key={n.id} className={`campana-item ${n.leida ? '' : 'sin-leer'}`}>
                <span className="campana-item-titulo">{n.titulo}</span>
                <span className="campana-item-mensaje">{n.mensaje}</span>
                <span className="campana-item-fecha">{etiquetas[n.tipo] ?? n.tipo} · {fechaHora(n.createdAt)} · {n.leida ? 'Leído' : 'Sin leer'}</span>
                {!n.leida && <button type="button" className="boton secundario chico" disabled={bloqueado} aria-label={`Marcar como leído: ${n.titulo}`} onClick={() => void leer(n)}>{marcando === n.id ? 'Guardando…' : 'Marcar como leído'}</button>}
              </div>
            ))}
            <div className="campana-paginacion">
              <button type="button" className="boton secundario chico" disabled={bloqueado || pagina === 1} onClick={() => setPagina(p => p - 1)}>Anterior</button>
              <span role="status">Página {pagina} de {Math.max(1, Math.ceil(bandeja.total / POR_PAGINA))}</span>
              <button type="button" className="boton secundario chico" disabled={bloqueado || pagina * POR_PAGINA >= bandeja.total} onClick={() => setPagina(p => p + 1)}>Siguiente</button>
            </div>
          </>}
        </section>
      )}
    </div>
  );
}
