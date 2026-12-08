import { useState } from 'react';
import { api, mensajeDeError } from '../../api/client';

interface Preview {
  revision: number;
  inscritos: number;
  materias: { id: number; clave: string; nombre: string }[];
}

export function ConciliarMateriasGrupo({ grupoId, actualizar, deshabilitado }: {
  grupoId: number;
  actualizar: () => Promise<void>;
  deshabilitado: boolean;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [evidencia, setEvidencia] = useState('');
  const [confirmado, setConfirmado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const ruta = '/academico/grupos/' + grupoId + '/conciliacion-materias';
  async function consultar() {
    setOcupado(true); setError(''); setPreview(null); setConfirmado(false);
    try { const { data } = await api.get<Preview>(ruta); setPreview(data); }
    catch (e) { setError(mensajeDeError(e)); }
    finally { setOcupado(false); }
  }
  async function aplicar() {
    if (!preview || !confirmado || evidencia.trim().length < 8 || ocupado) return;
    setOcupado(true); setError('');
    try {
      await api.post(ruta, { revision: preview.revision, materiaIds: preview.materias.map(m => m.id), confirmado: true, evidencia: evidencia.trim() });
      setPreview(null); setEvidencia(''); setConfirmado(false);
      await actualizar();
    } catch (e) { setError(mensajeDeError(e)); }
    finally { setOcupado(false); }
  }
  return <section className="panel" aria-label="Conciliar materias obligatorias">
    <h2>Recuperar materias obligatorias del grupo</h2>
    <p>Consulta la revisión conservada del periodo. Solo se agregan materias obligatorias autorizadas a grupos vacíos configurables; no se generan cargos, calificaciones ni docentes.</p>
    <button type="button" disabled={ocupado || deshabilitado} onClick={() => void consultar()}>Revisar distribución conservada</button>
    {ocupado && <p role="status">Procesando conciliación…</p>}
    {error && <p role="alert">{error}</p>}
    {preview && <div>
      <p>Revisión {preview.revision} · {preview.inscritos} alumnos inscritos · {preview.materias.length} materias por agregar</p>
      <ul>{preview.materias.map(m => <li key={m.id}>{m.clave} — {m.nombre}</li>)}</ul>
      <label>Referencia de autorización institucional<input value={evidencia} maxLength={300} disabled={ocupado} onChange={e => setEvidencia(e.target.value)} /></label>
      <label className="casilla"><input type="checkbox" checked={confirmado} disabled={ocupado} onChange={e => setConfirmado(e.target.checked)} />Confirmo la incorporación de estas materias al grupo.</label>
      <button type="button" disabled={ocupado || deshabilitado || !confirmado || evidencia.trim().length < 8} onClick={() => void aplicar()}>Confirmar conciliación</button>
      <button type="button" disabled={ocupado} onClick={() => { setPreview(null); setConfirmado(false); }}>Cancelar</button>
    </div>}
  </section>;
}
