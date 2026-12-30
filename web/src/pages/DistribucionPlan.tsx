import { SoloEdicion, useSoloConsulta } from '../auth/SoloConsulta';
import { HistorialDistribucion } from '../components/HistorialDistribucion';
import { ImportarDistribucion, PreviewDistribucion } from '../components/ImportarDistribucion';
import { ControlDocumentalPlan } from '../components/ControlDocumentalPlan';
import { FormEvent, useEffect, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { SelectorBuscable } from '../components/SelectorBuscable';

type Materia = { id: number; nombre: string; clave: string };
type Fila = {
  materiaId: number;
  periodo: number;
  tipo: string;
  creditos: string;
  horas: string;
  requisitos: number[];
};
const inicial = { revision: 0, duracion: '', modalidad: '', periodicidad: '', fuente: '' };
export function DistribucionPlan({ id, volver }: { id: string; volver: () => void }) {
  const soloConsulta = useSoloConsulta();
  const [cabecera, setCabecera] = useState(inicial);
  const [catalogo, setCatalogo] = useState<Materia[]>([]),
    [filas, setFilas] = useState<Fila[]>([]);
  const [publicado, setPublicado] = useState(false),
    [listo, setListo] = useState(false);
  const [ocupado, setOcupado] = useState(false),
    [error, setError] = useState(''),
    [mensaje, setMensaje] = useState('');
  const [seleccion, setSeleccion] = useState<number[]>([]),
    [periodo, setPeriodo] = useState('1');
  const [buscarPendientes, setBuscarPendientes] = useState('');
  const [intento, setIntento] = useState(0);
  const [seriacion, setSeriacion] = useState<number | null>(null);
  const [plantelId,setPlantelId] = useState(0);
  const [titulo, setTitulo] = useState('');
  const ruta = '/academico/catalogos/carreras/' + id;
  useEffect(() => {
    let vigente = true;
    setError('');
    Promise.all([api.get(ruta), api.get(ruta + '/distribucion')])
      .then(([c, { data }]) => {
        if (!vigente) return;
        setPlantelId(c.data.plantelId);
        setTitulo(c.data.nombre + ' · ' + c.data.versionPlan);
        setCatalogo(data.catalogo);
        setPublicado(data.publicado);
        if (data.plan) {
          const { revision, duracion, modalidad, periodicidad, fuente, materias } = data.plan;
          setCabecera({ revision, duracion: String(duracion), modalidad, periodicidad, fuente });
          setFilas(
            materias.map((m: Fila) => ({ ...m, creditos: String(m.creditos), horas: String(m.horas) })),
          );
        }
        setListo(true);
      })
      .catch((err) => {
        if (vigente) setError(mensajeDeError(err));
      });
    return () => {
      vigente = false;
    };
  }, [ruta, intento]);
  const mapa = new Map(filas.map((f) => [f.materiaId, f]));
  const nombre = new Map(catalogo.map((m) => [m.id, m.nombre]));
  const duracion = Number(cabecera.duracion);
  const duracionValida = Number.isInteger(duracion) && duracion >= 1 && duracion <= 1000;
  const periodoValido = duracionValida && Number.isInteger(Number(periodo)) && Number(periodo) >= 1 && Number(periodo) <= duracion;
  const etiquetaPeriodo = cabecera.periodicidad === 'CUATRIMESTRAL' ? 'Cuatrimestre' : cabecera.periodicidad === 'SEMESTRAL' ? 'Semestre' : cabecera.periodicidad === 'ANUAL' ? 'Año' : 'Periodo';
  const pendientes = catalogo.filter(m => !mapa.has(m.id));
  const busqueda = buscarPendientes.trim().toLocaleLowerCase('es');
  const visibles = pendientes.filter(m => (m.clave + ' ' + m.nombre).toLocaleLowerCase('es').includes(busqueda));
  const periodos = [...new Set(filas.map(f => f.periodo))].sort((a, b) => a - b);
  const grupos = [
    { periodo: 0, materias: visibles },
    ...periodos.map(p => ({ periodo: p, materias: catalogo.filter(m => mapa.get(m.id)?.periodo === p) })),
  ];
  const editar = (id: number, cambios: Partial<Fila>) =>
    setFilas((fs) => fs.map((f) => (f.materiaId === id ? { ...f, ...cambios } : f)));
  const asignar = () => {
    if (!periodoValido || !seleccion.length) return;
    setMensaje('');
    setFilas((fs) => [
      ...fs.filter((f) => !seleccion.includes(f.materiaId)),
      ...seleccion.map((materiaId) => ({
        tipo: 'OBLIGATORIA',
        creditos: '',
        horas: '',
        requisitos: [],
        ...mapa.get(materiaId),
        materiaId,
        periodo: Number(periodo),
      })),
    ]);
    setSeleccion([]);
  };
  const aplicarExcel=(r:PreviewDistribucion)=>{
    setCabecera({revision:r.plan.revision,duracion:String(r.plan.duracion),modalidad:r.plan.modalidad,periodicidad:r.plan.periodicidad,fuente:r.plan.fuente});
    setCatalogo(r.catalogo);setFilas(r.plan.materias.map(f=>({...f,creditos:String(f.creditos),horas:String(f.horas)})));
    setSeleccion([]);setSeriacion(null);setBuscarPendientes('');setError('');setMensaje('');
  };
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (ocupado) return;
    setMensaje('');
    if (!duracionValida || filas.some(f => f.periodo < 1 || f.periodo > duracion)) {
      setError('Revisa la duración: hay materias fuera de los periodos configurados.');
      return;
    }
    if (publicado && catalogo.some(m => !mapa.has(m.id))) { setError('Distribuye todas las materias de la malla publicada antes de guardar.'); return; }
    if(filas.some(f=>!f.creditos.trim()||!f.horas.trim())){setError('Indica créditos y horas de cada materia; un dato vacío no equivale a cero.');return;}
    setOcupado(true);
    setError('');
    setMensaje('');
    try {
      const { data } = await api.patch(ruta + '/distribucion', {
        ...cabecera,
        duracion: Number(cabecera.duracion),
        materias: filas.map((f) => ({ ...f, creditos: Number(f.creditos), horas: Number(f.horas) })),
      });
      setCabecera((c) => ({ ...c, revision: data.revision }));
      setMensaje('Distribución guardada.');
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <main>
      <button disabled={ocupado} onClick={volver}>
        Volver a carreras y planes
      </button>
      <h1>Distribución curricular</h1>
      <p className="texto-ayuda">Selecciona materias del catálogo, distribúyelas por periodo y guarda el plan. Los grupos con periodo configurado recuperan sus materias obligatorias; después asigna los docentes en Grupos.</p>
      {!listo && !error && <p role="status">Cargando plan de estudios…</p>}
      {!listo && error && <button type="button" onClick={() => setIntento(n => n + 1)}>Reintentar carga del plan</button>}
      <h2>{titulo}</h2>
      {error && <p role="alert">{error}</p>}
      {mensaje && <p role="status">{mensaje}</p>}
      {listo && !soloConsulta && <ImportarDistribucion key={id} ruta={ruta} deshabilitado={ocupado} aplicar={aplicarExcel}/>}
      {listo && (
        <form onSubmit={guardar}>
          <fieldset disabled={ocupado || soloConsulta}>
            <legend>Programa autorizado</legend>
            <label>
              Duración en periodos
              <input
                required
                type="number"
                min="1"
                max="1000"
                value={cabecera.duracion}
                onChange={(e) => setCabecera({ ...cabecera, duracion: e.target.value })}
              />
            </label>
            <label>
              Modalidad
              <input
                required
                maxLength={80}
                value={cabecera.modalidad}
                onChange={(e) => setCabecera({ ...cabecera, modalidad: e.target.value })}
              />
            </label>
            <label>
              Periodicidad
              <select
                required
                value={cabecera.periodicidad}
                onChange={(e) => setCabecera({ ...cabecera, periodicidad: e.target.value })}
              >
                <option value="">Selecciona…</option>
                {['ANUAL', 'SEMESTRAL', 'CUATRIMESTRAL'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Referencia del programa autorizado
              <input
                required
                maxLength={300}
                value={cabecera.fuente}
                onChange={(e) => setCabecera({ ...cabecera, fuente: e.target.value })}
              />
            </label>
          </fieldset>
          <fieldset disabled={ocupado || soloConsulta}>
            <legend>Materias por periodo</legend>
            <section className="panel" aria-label="Resumen curricular">
              <p role="status"><strong>{filas.length} materias distribuidas</strong> · {pendientes.length} pendientes · {periodos.filter(p => p >= 1 && p <= duracion).length} de {duracionValida ? duracion : '—'} periodos con materias</p>
              {publicado && <><progress aria-label="Avance de distribución oficial" value={filas.length} max={catalogo.length || 1} /><p>Completa todas las materias de la malla publicada antes de guardar.</p></>}
              {!publicado && <p>El catálogo es institucional: puedes reutilizar materias existentes en distintos planes.</p>}
            </section>
            {!publicado && (
              <SelectorBuscable<Materia>
                ruta="/academico/materias/listado"
                valor=""
                cambiar={() => {}}
                etiqueta="Agregar materia"
                texto={(m) => m.clave + ' · ' + m.nombre}
                requerido={false}
                alSeleccionar={(m) => {
                  if (!m) return;
                  setCatalogo(prev => prev.some(x => x.id === m.id) ? prev : [...prev, m]);
                  setSeleccion(prev => prev.includes(m.id) ? prev : [...prev, m.id]);
                  setBuscarPendientes('');
                }}
              />
            )}
            <div className="fila">
              <label>Periodo de destino
                <select disabled={!duracionValida} value={periodo} onChange={e => setPeriodo(e.target.value)}>
                  <option value="">Selecciona…</option>
                  {duracionValida && Array.from({ length: duracion }, (_, i) => <option key={i + 1} value={i + 1}>{etiquetaPeriodo} {i + 1}</option>)}
                </select>
              </label>
              <button type="button" disabled={!seleccion.length || !periodoValido} onClick={asignar}>Asignar seleccionadas al periodo</button>
              <button type="button" disabled={!seleccion.length} onClick={() => setSeleccion([])}>Limpiar selección</button>
              <span role="status">{seleccion.length} seleccionadas</span>
            </div>
            <p className="texto-ayuda">Selecciona materias pendientes o ya distribuidas para moverlas. No se cambian grupos ni expedientes existentes.</p>
            <label>Buscar materias pendientes
              <input type="search" value={buscarPendientes} onChange={e => setBuscarPendientes(e.target.value)} />
            </label>
            <button type="button" disabled={!visibles.length} onClick={() => setSeleccion(prev => [...new Set([...prev, ...visibles.map(m => m.id)])])}>Seleccionar pendientes visibles</button>
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Seleccionar</th>
                    <th>Materia</th>
                    <th>Periodo</th>
                    <th>Tipo</th>
                    <th>Créditos</th>
                    <th>Horas académicas</th>
                    <th>Seriación</th>
                  </tr>
                </thead>
                {grupos.map(grupo => (
                <tbody key={grupo.periodo}>
                  <tr><th scope="rowgroup" colSpan={7}>{grupo.periodo ? etiquetaPeriodo + ' ' + grupo.periodo : 'Materias sin distribuir'} · {grupo.materias.length} {grupo.materias.length === 1 ? 'materia' : 'materias'}{grupo.periodo > duracion && ' · Fuera de duración'}</th></tr>
                  {!grupo.materias.length && <tr><td colSpan={7} className="vacio">{pendientes.length ? 'No hay pendientes que coincidan con la búsqueda.' : 'No hay materias pendientes en el catálogo seleccionado.'}</td></tr>}
                  {grupo.materias.map((m) => {
                    const f = mapa.get(m.id);
                    return (
                      <tr key={m.id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={'Seleccionar ' + m.nombre}
                            checked={seleccion.includes(m.id)}
                            onChange={(e) =>
                              setSeleccion(
                                e.target.checked
                                  ? [...seleccion, m.id]
                                  : seleccion.filter((id) => id !== m.id),
                              )
                            }
                          />
                        </td>
                        <th>
                          {m.clave} · {m.nombre}
                        </th>
                        {f ? (
                          <>
                            <td>
                              {etiquetaPeriodo} {f.periodo}{' '}
                              <button
                                type="button"
                                onClick={() =>
                                  setFilas((fs) =>
                                    fs
                                      .filter((x) => x.materiaId !== m.id)
                                      .map((x) => ({
                                        ...x,
                                        requisitos: x.requisitos.filter((id) => id !== m.id),
                                      })),
                                  )
                                }
                              >
                                Retirar del periodo
                              </button>
                            </td>
                            <td>
                              <select
                                aria-label={'Tipo de ' + m.nombre}
                                value={f.tipo}
                                onChange={(e) => editar(m.id, { tipo: e.target.value })}
                              >
                                <option>OBLIGATORIA</option>
                                <option>OPTATIVA</option>
                              </select>
                            </td>
                            {(['creditos', 'horas'] as const).map((k) => (
                              <td key={k}>
                                <input
                                  aria-label={k + ' de ' + m.nombre}
                                  type="number"
                                  min="0"
                                  step="any"
                                  required
                                  value={f[k]}
                                  onChange={(e) => editar(m.id, { [k]: e.target.value })}
                                />
                              </td>
                            ))}
                            <td>
                              <button
                                type="button"
                                aria-expanded={seriacion === m.id}
                                onClick={() => setSeriacion(seriacion === m.id ? null : m.id)}
                              >
                                Requisitos ({f.requisitos.length})
                              </button>
                              {seriacion === m.id && (
                                <select
                                  multiple
                                  aria-label={'Requisitos de ' + m.nombre}
                                  value={f.requisitos.map(String)}
                                  onChange={(e) =>
                                    editar(m.id, {
                                      requisitos: Array.from(e.target.selectedOptions, (o) =>
                                        Number(o.value),
                                      ),
                                    })
                                  }
                                >
                                  {filas
                                    .filter(
                                      (x) => x.periodo < f.periodo || f.requisitos.includes(x.materiaId),
                                    )
                                    .map((x) => (
                                      <option key={x.materiaId} value={x.materiaId}>
                                        {nombre.get(x.materiaId)}
                                      </option>
                                    ))}
                                </select>
                              )}
                            </td>
                          </>
                        ) : (
                          <td colSpan={5}>Sin distribuir</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                ))}
              </table>
            </div>
            <SoloEdicion><button className="boton">Guardar distribución</button></SoloEdicion>
          </fieldset>
        </form>
      )}
      {listo && <HistorialDistribucion key={id} ruta={ruta} revisionActual={cabecera.revision} catalogo={catalogo} />}
      {listo && <ControlDocumentalPlan id={id} plantelId={plantelId} materias={catalogo.filter(m=>mapa.has(m.id))}/>}
    </main>
  );
}
