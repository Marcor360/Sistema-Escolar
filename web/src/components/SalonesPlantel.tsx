import { FormEvent, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { SoloEdicion } from '../auth/SoloConsulta';

export interface Salon { id: number; nombre: string; capacidad: number | null; activo: boolean }

const VACIO = { nombre: '', capacidad: '' };

/** Alta, edición y desactivación de los salones de un plantel. */
export function SalonesPlantel({ plantelId, salones, alCambiar }: { plantelId: number; salones: Salon[]; alCambiar: () => void }) {
  const [form, setForm] = useState(VACIO);
  const [editando, setEditando] = useState<Salon | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  const abrir = (salon: Salon | null) => {
    setEditando(salon);
    setForm(salon ? { nombre: salon.nombre, capacidad: String(salon.capacidad ?? '') } : VACIO);
    setError('');
  };
  const ejecutar = async (operacion: () => Promise<unknown>) => {
    setEnviando(true);
    setError('');
    try {
      await operacion();
      abrir(null);
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  };
  const guardar = (e: FormEvent) => {
    e.preventDefault();
    const datos = { nombre: form.nombre.trim(), capacidad: form.capacidad ? Number(form.capacidad) : null };
    void ejecutar(() => editando
      ? api.patch(`/horarios/salones/${editando.id}`, datos)
      : api.post('/horarios/salones', { ...datos, plantelId }));
  };

  return (
    <details className="panel">
      <summary>Salones del plantel ({salones.length})</summary>
      <SoloEdicion><form className="fila" onSubmit={guardar}>
        <div className="campo">
          <label htmlFor="salon-nombre">Nombre del salón</label>
          <input id="salon-nombre" required maxLength={60} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
        </div>
        <div className="campo">
          <label htmlFor="salon-capacidad">Capacidad (opcional)</label>
          <input id="salon-capacidad" type="number" min={1} max={1000} value={form.capacidad} onChange={(e) => setForm({ ...form, capacidad: e.target.value })} />
        </div>
        <button className="boton" disabled={enviando}>{editando ? 'Guardar salón' : 'Agregar salón'}</button>
        {editando && <button type="button" className="boton secundario" disabled={enviando} onClick={() => abrir(null)}>Cancelar edición</button>}
      </form></SoloEdicion>
      {error && <p className="mensaje-error" role="alert">{error}</p>}
      {salones.length > 0 && (
        <div className="tabla-contenedor">
          <table className="tabla">
            <thead><tr><th>Salón</th><th>Capacidad</th><th>Estado</th><SoloEdicion><th>Acciones</th></SoloEdicion></tr></thead>
            <tbody>
              {salones.map((salon) => (
                <tr key={salon.id}>
                  <td>{salon.nombre}</td>
                  <td>{salon.capacidad ?? 'Sin definir'}</td>
                  <td>{salon.activo ? 'Activo' : 'Inactivo'}</td>
                  <SoloEdicion><td className="acciones">
                    <button type="button" className="boton secundario" aria-label={`Editar ${salon.nombre}`} disabled={enviando} onClick={() => abrir(salon)}>Editar</button>
                    <button type="button" className="boton secundario" aria-label={`${salon.activo ? 'Desactivar' : 'Activar'} ${salon.nombre}`} disabled={enviando}
                      onClick={() => void ejecutar(() => api.patch(`/horarios/salones/${salon.id}`, { activo: !salon.activo }))}>
                      {salon.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </td></SoloEdicion>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
