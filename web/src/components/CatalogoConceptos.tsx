import { SoloEdicion } from '../auth/SoloConsulta';
import { sugerenciasPorNivel, nivelesSugerencia, type NivelSugerencia } from './conceptos-sugeridos';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
interface Concepto { id: number; clave: string; nombre: string; tipo: string; montoBase: number; activo: boolean; aplicaRecargo: boolean }
const inicial = { clave: '', nombre: '', tipo: 'OTRO', montoBase: '0', aplicaRecargo: false, activo: true };
export function CatalogoConceptos({ cambiado }: { cambiado: () => void }) {
  const [datos, setDatos] = useState<Concepto[]>([]); const [form, setForm] = useState(inicial); const [id, setId] = useState<number | null>(null);
  const [nivel, setNivel] = useState<NivelSugerencia>('TODOS');
  const [enviando, setEnviando] = useState(false); const [cargando, setCargando] = useState(true); const [error, setError] = useState(''); const [mensaje, setMensaje] = useState('');
  const cargar = useCallback(async () => { setCargando(true); try { const { data } = await api.get<Concepto[]>('/finanzas/conceptos', { params: { incluirInactivos: true } }); setDatos(data); } finally { setCargando(false); } }, []);
  useEffect(() => { void cargar().catch((err) => setError(mensajeDeError(err))); }, [cargar]);
  const guardar = async (e: FormEvent) => { e.preventDefault(); if (enviando) return; setEnviando(true); setError(''); setMensaje('');
    try { const datos = { ...form, montoBase: Number(form.montoBase) }; if (id) await api.patch(`/finanzas/conceptos/${id}`, { clave: datos.clave, nombre: datos.nombre, montoBase: datos.montoBase, aplicaRecargo: datos.aplicaRecargo, activo: datos.activo }); else { const { activo: _activo, ...alta } = datos; void _activo; await api.post('/finanzas/conceptos', alta); }
      setForm(inicial); setId(null); await cargar(); cambiado(); setMensaje('Concepto guardado');
    } catch (err) { setError(mensajeDeError(err)); } finally { setEnviando(false); }
  };
  return <section className="panel"><h2>Catálogo de conceptos</h2><p>La beca o descuento reduce el cargo. Los recargos se calculan sobre el cargo vencido y solo si el concepto tiene «Aplica recargo» habilitado.</p>
    {error && <p role="alert" className="mensaje-error">{error} <button type="button" onClick={() => { void cargar().then(() => setError('')).catch((err) => setError(mensajeDeError(err))); }}>Reintentar consulta</button></p>}{mensaje && <p role="status">{mensaje}</p>}
    <SoloEdicion><p className="texto-ayuda">Una vez creado, el tipo de concepto no se modifica: si corresponde a otra clasificación, registra otro concepto y desactiva el anterior cuando proceda. Puedes crear un concepto con tarifa base $0 para definirla más adelante: registrarlo no genera adeudos. Antes de emitir cargos, Finanzas debe autorizar una tarifa válida. Editar la tarifa base no modifica automáticamente los importes de cargos ya emitidos. Las colegiaturas se generan desde su flujo propio para evitar duplicados.</p>
    <p className="texto-ayuda">Los ejemplos siguientes no son cargos obligatorios ni tarifas oficiales. Antes de crear cada concepto, Finanzas debe comprobar el servicio, el costo autorizado y el contrato vigente. No incluir derechos gubernamentales cobrados directamente por una autoridad.</p>
    <div className="fila">
      <label htmlFor="filtro-concepto-nivel">Nivel de referencia</label>
      <select id="filtro-concepto-nivel" value={nivel} onChange={e => setNivel(e.target.value as NivelSugerencia)}>
        {nivelesSugerencia.map(n => <option key={n} value={n}>{n === 'TODOS' ? 'Servicios comunes' : n === 'SUPERIOR' ? 'Educación superior y posgrado' : n}</option>)}
      </select>
      <label htmlFor="plantilla-concepto">Ejemplo de cargo adicional</label>
      <select id="plantilla-concepto" value={sugerenciasPorNivel(nivel).some(s => s.clave === form.clave) ? form.clave : ''} onChange={e => {
        const sugerencia = sugerenciasPorNivel(nivel).find(c => c.clave === e.target.value);
        if (sugerencia) { setId(null); setForm({ ...inicial, clave: sugerencia.clave, nombre: sugerencia.nombre }); }
      }}>
        <option value="">Selecciona una sugerencia…</option>
        {sugerenciasPorNivel(nivel).map(c => <option key={c.clave} value={c.clave}>{c.nombre}</option>)}
      </select>
    </div>
    {id !== null && ['BECA', 'DESCUENTO', 'RECARGO'].includes(form.tipo) && <p className="texto-ayuda" role="status">Este concepto histórico conserva su clasificación. Puedes corregir los demás campos, pero becas, descuentos y recargos se aplican mediante sus flujos propios.</p>}<form onSubmit={guardar} className="conceptos-formulario"><label htmlFor="concepto-clave">Clave<input id="concepto-clave" required maxLength={20} value={form.clave} onChange={(e) => setForm({ ...form, clave: e.target.value })} /></label><label htmlFor="concepto-nombre">Nombre<input id="concepto-nombre" required maxLength={120} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></label><label htmlFor="concepto-tipo">Tipo<select id="concepto-tipo" disabled={id !== null} value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>{id !== null && ['BECA', 'DESCUENTO', 'RECARGO'].includes(form.tipo) && <option value={form.tipo}>{form.tipo} (histórico)</option>}{['INSCRIPCION', 'COLEGIATURA', 'OTRO'].map((t) => <option key={t}>{t}</option>)}</select></label><label htmlFor="concepto-monto">Monto base<input id="concepto-monto" required type="number" min={0} step="0.01" value={form.montoBase} onChange={(e) => setForm({ ...form, montoBase: e.target.value })} /></label><label className="conceptos-casilla"><input type="checkbox" checked={form.aplicaRecargo} onChange={(e) => setForm({ ...form, aplicaRecargo: e.target.checked })} />Aplica recargo</label><label className="conceptos-casilla"><input type="checkbox" checked={form.activo} onChange={(e) => setForm({ ...form, activo: e.target.checked })} />Disponible para cargos nuevos</label><button className="boton" disabled={enviando}>{id ? 'Guardar corrección' : 'Crear concepto'}</button>{id && <button type="button" onClick={() => { setId(null); setForm(inicial); }}>Cancelar</button>}</form></SoloEdicion>
    {cargando && <p role="status">Cargando conceptos…</p>}<div className="tabla-contenedor" role="region" aria-label="Catálogo de conceptos" tabIndex={0}><table className="tabla" aria-busy={cargando}><thead><tr><th>Clave</th><th>Nombre</th><th>Tipo</th><th>Recargos</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{datos.map((c) => <tr key={c.id}><td>{c.clave}</td><td>{c.nombre}</td><td>{c.tipo}</td><td>{c.aplicaRecargo ? 'Habilitados' : 'Desactivados'}</td><td>{c.activo ? 'Activo' : 'Inactivo'}</td><td><SoloEdicion><button disabled={enviando} onClick={() => { setId(c.id); setForm({ clave: c.clave, nombre: c.nombre, tipo: c.tipo, montoBase: String(c.montoBase), activo: c.activo, aplicaRecargo: c.aplicaRecargo }); }}>Editar concepto</button></SoloEdicion></td></tr>)}{!cargando && !error && datos.length === 0 && <tr><td className="vacio" colSpan={6}>Todavía no hay conceptos. Puedes registrar uno sin emitir ningún cargo.</td></tr>}</tbody></table></div>
  </section>;
}
