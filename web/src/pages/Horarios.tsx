import { FormEvent, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { SoloConsulta, SoloEdicion, usePuedeVer, useSoloConsulta } from '../auth/SoloConsulta';
import { Encabezado } from '../components/Encabezado';
import { DIAS_SEMANA, HorarioSemanal, SesionHorario } from '../components/HorarioSemanal';
import { Salon, SalonesPlantel } from '../components/SalonesPlantel';
import { SelectorBuscable } from '../components/SelectorBuscable';
import { useConfirmacion } from '../components/useConfirmacion';
import { useDatos } from '../hooks/useDatos';

interface Grupo { id: number; nombre: string; ciclo: { clave: string }; plantel: { id: number; nombre: string } }
interface Clase { id: number; materia: { nombre: string }; docente: { usuario: { nombre: string; apellidoPaterno: string } } | null }
interface DatosGrupo { clases: Clase[]; sesiones: SesionHorario[]; salones: Salon[] }

const VACIO = { grupoMateriaId: '', diaSemana: '1', inicio: '', fin: '', salonId: '' };
const SIN_DATOS: DatosGrupo = { clases: [], sesiones: [], salones: [] };

export default function HorariosPage() {
  const { sesion } = useAuth();
  const roles = sesion?.roles ?? [];
  const puedeVer = usePuedeVer();
  // Superadmin administra horarios, pero solo docentes y alumnos tienen uno propio.
  const tienePropio = roles.includes('MAESTRO') || roles.includes('ALUMNO');
  const administra = roles.includes('ADMINISTRATIVO') || roles.includes('SUPERADMIN');
  return (
    <>
      <Encabezado titulo="Horarios" detalle="Clases de la semana por día, hora y salón" />
      {tienePropio && <MiHorario esDocente={roles.includes('MAESTRO')} />}
      {puedeVer('ADMINISTRATIVO') && <SoloConsulta activa={!administra}><HorariosPorGrupo /></SoloConsulta>}
    </>
  );
}

function MiHorario({ esDocente }: { esDocente: boolean }) {
  const { datos, cargando, error, recargar } = useDatos<SesionHorario[]>(async () => (await api.get('/horarios/mio')).data, []);
  return (
    <section className="panel">
      <h2>Mi horario</h2>
      {cargando && <p role="status">Cargando tu horario…</p>}
      {error && <ErrorConsulta mensaje={error} reintentar={recargar} />}
      {!cargando && !error && (datos.length === 0
        ? <p>Todavía no tienes clases programadas en el ciclo vigente.</p>
        : <HorarioSemanal sesiones={datos} detalle={(s) => [esDocente ? `Grupo ${s.grupo}` : s.docente, s.salon]} />)}
    </section>
  );
}

function HorariosPorGrupo() {
  const [grupo, setGrupo] = useState<Grupo>();
  return (
    <>
      <section className="panel">
        <h2>Horario por grupo</h2>
        <SelectorBuscable<Grupo>
          ruta="/academico/grupos" etiqueta="Grupo" valor={grupo ? String(grupo.id) : ''} cambiar={() => {}} alSeleccionar={setGrupo}
          texto={(g) => `${g.plantel.nombre} · ${g.ciclo.clave} · ${g.nombre}`}
        />
      </section>
      {grupo && <EditorGrupo key={grupo.id} grupo={grupo} />}
    </>
  );
}

function EditorGrupo({ grupo }: { grupo: Grupo }) {
  const { datos, cargando, error, recargar } = useDatos<DatosGrupo>(async () => {
    const [clases, sesiones, salones] = await Promise.all([
      api.get<Clase[]>(`/academico/grupos/${grupo.id}/materias`),
      api.get<SesionHorario[]>('/horarios', { params: { grupoId: grupo.id } }),
      api.get<Salon[]>('/horarios/salones', { params: { plantelId: grupo.plantel.id } }),
    ]);
    return { clases: clases.data, sesiones: sesiones.data, salones: salones.data };
  }, SIN_DATOS);
  const [form, setForm] = useState(VACIO);
  const [editando, setEditando] = useState<number | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorOperacion, setErrorOperacion] = useState('');
  const [mensaje, setMensaje] = useState('');
  const confirmacion = useConfirmacion();
  const soloConsulta = useSoloConsulta();
  const cambiar = (campo: keyof typeof VACIO) => (e: { target: { value: string } }) => setForm({ ...form, [campo]: e.target.value });

  const ejecutar = async (operacion: () => Promise<unknown>, exito: string) => {
    setEnviando(true);
    setErrorOperacion('');
    setMensaje('');
    try {
      await operacion();
      setMensaje(exito);
      setEditando(null);
      // Conserva la clase y el salón para capturar seguidos varios días.
      setForm((anterior) => ({ ...VACIO, grupoMateriaId: anterior.grupoMateriaId, salonId: anterior.salonId }));
      recargar();
    } catch (e) {
      setErrorOperacion(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  };
  const guardar = (e: FormEvent) => {
    e.preventDefault();
    const cuerpo = {
      grupoMateriaId: Number(form.grupoMateriaId), diaSemana: Number(form.diaSemana),
      inicio: form.inicio, fin: form.fin, salonId: form.salonId ? Number(form.salonId) : null,
    };
    void ejecutar(
      () => editando ? api.put(`/horarios/${editando}`, cuerpo) : api.post('/horarios', cuerpo),
      editando ? 'Horario actualizado.' : 'Clase agregada al horario.',
    );
  };
  const editar = (s: SesionHorario) => {
    setEditando(s.id);
    setErrorOperacion('');
    setMensaje('');
    setForm({ grupoMateriaId: String(s.grupoMateriaId), diaSemana: String(s.diaSemana), inicio: s.inicio, fin: s.fin, salonId: String(s.salonId ?? '') });
  };
  const quitar = async (s: SesionHorario) => {
    const dia = DIAS_SEMANA[s.diaSemana - 1].toLowerCase();
    if (await confirmacion.solicitar({ titulo: 'Quitar del horario', descripcion: `${s.materia}, ${dia} de ${s.inicio} a ${s.fin}.`, etiqueta: 'Quitar' })) {
      await ejecutar(() => api.delete(`/horarios/${s.id}`), 'Clase quitada del horario.');
    }
  };

  if (error) return <ErrorConsulta mensaje={error} reintentar={recargar} />;
  if (cargando && datos === SIN_DATOS) return <p role="status">Cargando horario del grupo…</p>;
  return (
    <>
      {confirmacion.elemento}
      <SoloEdicion><section className="panel">
        <h2>{editando ? 'Editar clase del horario' : 'Agregar clase al horario'}</h2>
        {datos.clases.length === 0 ? <p>Este grupo no tiene materias asignadas. Asígnalas en Grupos para programar su horario.</p> : (
          <form onSubmit={guardar} aria-busy={enviando}>
            <fieldset className="fila horario-form" disabled={enviando}>
              <legend className="texto-ayuda">El sistema avisa si el grupo, el docente o el salón ya están ocupados a esa hora.</legend>
              <div className="campo">
                <label htmlFor="horario-clase">Clase</label>
                {/* Una clase no se puede cambiar al editar; se quita y se agrega la otra. */}
                <select id="horario-clase" required disabled={editando !== null} value={form.grupoMateriaId} onChange={cambiar('grupoMateriaId')}>
                  <option value="">Selecciona…</option>
                  {datos.clases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.materia.nombre} · {c.docente ? `${c.docente.usuario.nombre} ${c.docente.usuario.apellidoPaterno}` : 'Sin docente'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label htmlFor="horario-dia">Día</label>
                <select id="horario-dia" value={form.diaSemana} onChange={cambiar('diaSemana')}>
                  {DIAS_SEMANA.map((dia, i) => <option key={dia} value={i + 1}>{dia}</option>)}
                </select>
              </div>
              <div className="campo">
                <label htmlFor="horario-inicio">Inicio</label>
                <input id="horario-inicio" type="time" required value={form.inicio} onChange={cambiar('inicio')} />
              </div>
              <div className="campo">
                <label htmlFor="horario-fin">Fin</label>
                <input id="horario-fin" type="time" required value={form.fin} onChange={cambiar('fin')} />
              </div>
              <div className="campo">
                <label htmlFor="horario-salon">Salón (opcional)</label>
                <select id="horario-salon" value={form.salonId} onChange={cambiar('salonId')}>
                  <option value="">Sin salón</option>
                  {datos.salones.filter((s) => s.activo || String(s.id) === form.salonId).map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select>
              </div>
              <button className="boton">{enviando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Agregar al horario'}</button>
              {editando && <button type="button" className="boton secundario" onClick={() => { setEditando(null); setForm(VACIO); setErrorOperacion(''); }}>Cancelar edición</button>}
            </fieldset>
          </form>
        )}
        {errorOperacion && <p className="mensaje-error" role="alert">{errorOperacion}</p>}
        {mensaje && <p className="mensaje-ok" role="status">{mensaje}</p>}
      </section></SoloEdicion>
      <section className="panel">
        <h2>Semana del grupo {grupo.nombre}</h2>
        <HorarioSemanal
          sesiones={datos.sesiones}
          detalle={(s) => [s.docente ?? 'Sin docente', s.salon]}
          acciones={soloConsulta ? undefined : (s) => (
            <span className="acciones">
              <button type="button" className="boton secundario" disabled={enviando} aria-label={`Editar ${s.materia}, ${DIAS_SEMANA[s.diaSemana - 1]} ${s.inicio}`} onClick={() => editar(s)}>Editar</button>
              <button type="button" className="boton secundario" disabled={enviando} aria-label={`Quitar ${s.materia}, ${DIAS_SEMANA[s.diaSemana - 1]} ${s.inicio}`} onClick={() => void quitar(s)}>Quitar</button>
            </span>
          )}
        />
      </section>
      <SalonesPlantel plantelId={grupo.plantel.id} salones={datos.salones} alCambiar={recargar} />
    </>
  );
}

function ErrorConsulta({ mensaje, reintentar }: { mensaje: string; reintentar: () => void }) {
  return <p role="alert" className="mensaje-error">{mensaje} <button type="button" className="boton secundario" onClick={reintentar}>Reintentar</button></p>;
}
