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
  const [seriacion, setSeriacion] = useState<number | null>(null);
  const [plantelId,setPlantelId] = useState(0);
  const [titulo, setTitulo] = useState('');
  const ruta = '/academico/catalogos/carreras/' + id;
  useEffect(() => {
    let vigente = true;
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
  }, [ruta]);
  const mapa = new Map(filas.map((f) => [f.materiaId, f]));
  const nombre = new Map(catalogo.map((m) => [m.id, m.nombre]));
  const editar = (id: number, cambios: Partial<Fila>) =>
    setFilas((fs) => fs.map((f) => (f.materiaId === id ? { ...f, ...cambios } : f)));
  const asignar = () => {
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
    setSeleccion([]);setSeriacion(null);setError('');setMensaje('');
  };
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (ocupado) return;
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
      <h2>{titulo}</h2>
      {error && <p role="alert">{error}</p>}
      {mensaje && <p role="status">{mensaje}</p>}
      {listo && <ImportarDistribucion key={id} ruta={ruta} deshabilitado={ocupado} aplicar={aplicarExcel}/>}
      {listo && (
        <form onSubmit={guardar}>
          <fieldset disabled={ocupado}>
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
          <fieldset disabled={ocupado}>
            <legend>Materias por periodo</legend>
            {publicado && <p role="status">{catalogo.filter(m => mapa.has(m.id)).length} de {catalogo.length} materias distribuidas. Completa todas antes de guardar.</p>}
            {!publicado && (
              <SelectorBuscable<Materia>
                ruta="/academico/materias/listado"
                valor=""
                cambiar={() => {}}
                etiqueta="Agregar materia"
                texto={(m) => m.clave + ' · ' + m.nombre}
                requerido={false}
                alSeleccionar={(m) => {
                  if (m && !nombre.has(m.id)) setCatalogo([...catalogo, m]);
                }}
              />
            )}
            <label>
              Periodo de destino
              <input
                type="number"
                min={1}
                max={Number(cabecera.duracion) || 1000}
                value={periodo}
                onChange={(e) => setPeriodo(e.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={
                !seleccion.length || Number(periodo) < 1 || Number(periodo) > Number(cabecera.duracion)
              }
              onClick={asignar}
            >
              Asignar seleccionadas al periodo
            </button>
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
                <tbody>
                  {catalogo.map((m) => {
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
                              {f.periodo}{' '}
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
                                Retirar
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
              </table>
            </div>
            <button className="boton">Guardar distribución</button>
          </fieldset>
        </form>
      )}
      {listo && <HistorialDistribucion key={id} ruta={ruta} revisionActual={cabecera.revision} catalogo={catalogo} />}
      {listo && <ControlDocumentalPlan id={id} plantelId={plantelId} materias={catalogo.filter(m=>mapa.has(m.id))}/>}
    </main>
  );
}
