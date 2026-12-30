import { SoloEdicion, useSoloConsulta } from '../auth/SoloConsulta';
import { VinculacionCurricular } from './VinculacionCurricular';
import { ListadoResolucionesPlan } from './ListadoResolucionesPlan';
import { FormEvent, useEffect, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { SelectorBuscable } from './SelectorBuscable';

type Materia = { id: number; nombre: string; clave: string };
type Rvoe = { numero: string; desde: string; evidencia: string };
export function ControlDocumentalPlan({
  id,
  plantelId,
  materias,
}: {
  id: string;
  plantelId: number;
  materias: Materia[];
}) {
  const soloConsulta = useSoloConsulta();
  const ruta = '/academico/control-curricular/planes/' + id;
  const [recargaResoluciones,setRecargaResoluciones]=useState(0);
  const [vista, setVista] = useState(''),
    [error, setError] = useState(''),
    [mensaje, setMensaje] = useState(''),
    [ocupado, setOcupado] = useState(false);
  const [versiones, setVersiones] = useState<Rvoe[]>([]),
    [original, setOriginal] = useState('');
  const [alumno, setAlumno] = useState(''),
    [revision, setRevision] = useState(0),
    [catalogo, setCatalogo] = useState(''),
    [decimales, setDecimales] = useState(''),
    [fuente, setFuente] = useState(''),
    [listo, setListo] = useState(false);
  useEffect(() => {
    let activa = true;
    setError('');
    setMensaje('');
    setListo(false);
    if (vista === 'rvoe' || vista === 'certificacion')
      api
        .get(ruta + '/' + vista)
        .then(({ data }) => {
          if (!activa) return;
          if (vista === 'rvoe') {
            setOriginal(data.original || '');
            setVersiones(data.versiones);
          } else {
            const c = data.configuracion;
            setRevision(c?.revision ?? 0);
            setFuente(c?.evidencia ?? '');
            setDecimales(String(c?.decimalesPromedio ?? ''));
            setCatalogo(
              c?.asignaturas
                .map(
                  (a: { clave: string; idAsignatura: string; idTipoAsignatura: string; creditos: string }) =>
                    [a.clave, a.idAsignatura, a.idTipoAsignatura, a.creditos].join('\t'),
                )
                .join('\n') ?? '',
            );
          }
          setListo(true);
        })
        .catch((e) => {
          if (activa) setError(mensajeDeError(e));
        });
    else setListo(true);
    return () => {
      activa = false;
    };
  }, [vista, ruta]);
  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado) return;
    const form = e.currentTarget,
      datos = Object.fromEntries(new FormData(form));
    setOcupado(true);
    setError('');
    setMensaje('');
    try {
      if (vista === 'rvoe') {
        const { data } = await api.post(ruta + '/rvoe', datos);
        setVersiones((v) => [data, ...v].sort((a, b) => b.desde.localeCompare(a.desde)));
        form.reset();
      }
      if (vista === 'resoluciones') {
        await api.post(ruta + '/resoluciones', {
          ...datos,
          alumnoId: Number(alumno),
          materiaId: Number(datos.materiaId),
        });
        form.reset();
        setAlumno('');
        setRecargaResoluciones(n=>n+1);
      }
      if (vista === 'certificacion') {
        const asignaturas = catalogo
          .trim()
          .split(/\r?\n/)
          .map((linea) => {
            const campos = linea.split('\t');
            if (campos.length !== 4)
              throw new Error('Cada renglón requiere cuatro columnas separadas por tabuladores');
            const [clave, idAsignatura, idTipoAsignatura, creditos] = campos.map((s) => s.trim());
            return { clave, idAsignatura, idTipoAsignatura, creditos };
          });
        const { data } = await api.post(ruta + '/certificacion', {
          revision,
          decimalesPromedio: Number(decimales),
          evidencia: fuente,
          asignaturas,
        });
        setRevision(data.revision);
      }
      setMensaje('Registro guardado.');
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="panel">
      <h2>Control documental del plan</h2>
      <div className="fila">
        {[
          ['rvoe', 'Historial de RVOE'],
          ['resoluciones', 'Equivalencias y revalidaciones'],
          ['certificacion', 'Certificación'],
          ['revisionAlumno', 'Revisión por alumno'],
        ].map(([k, t]) => (
          <button
            type="button"
            key={k}
            disabled={ocupado}
            aria-pressed={vista === k}
            onClick={() => setVista(k)}
          >
            {t}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {mensaje && <p role="status">{mensaje}</p>}
      {vista==='resoluciones' && <ListadoResolucionesPlan key={id} ruta={ruta} recarga={recargaResoluciones} materias={materias}/>}
      {vista === 'revisionAlumno' && <VinculacionCurricular key={id} ruta={ruta} plantelId={plantelId} />}
      {vista && vista !== 'revisionAlumno' && !(soloConsulta && vista === 'resoluciones') && listo && (
        <form key={vista} onSubmit={guardar}>
          <fieldset disabled={ocupado || soloConsulta}>
            {vista === 'rvoe' && (
              <>
                <legend>Vigencia del reconocimiento</legend>
                {original && <p>RVOE de la publicación original: {original}</p>}
                <ul>
                  {versiones.map((v) => (
                    <li key={v.desde}>
                      {v.numero} · Desde {v.desde} · {v.evidencia}
                    </li>
                  ))}
                </ul>
                <label>
                  Número de RVOE
                  <input name="numero" required maxLength={40} />
                </label>
                <label>
                  Vigente desde
                  <input name="desde" type="date" required />
                </label>
                <label>
                  Referencia del acuerdo
                  <input required name="evidencia" minLength={8} maxLength={300} />
                </label>
              </>
            )}
            {vista === 'resoluciones' && (
              <>
                <legend>Registrar resolución oficial</legend>
                <SelectorBuscable<{ id: number; matricula: string }>
                  ruta="/alumnos"
                  etiqueta="Alumno"
                  valor={alumno}
                  cambiar={setAlumno}
                  filtros={{ plantelId }}
                  texto={(a) => a.matricula}
                />
                <label>
                  Materia incluida en la resolución
                  <select name="materiaId" required defaultValue="">
                    <option value="">Seleccionar</option>
                    {materias.map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.clave} · {m.nombre}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Tipo de resolución
                  <select name="tipo">
                    <option>EQUIVALENCIA</option>
                    <option>REVALIDACION</option>
                  </select>
                </label>
                <label>
                  Folio oficial
                  <input required name="folio" maxLength={80} />
                </label>
                <label>
                  Fecha de resolución
                  <input required type="date" name="fecha" />
                </label>
                <label>
                  Institución y estudios de procedencia
                  <input required name="procedencia" minLength={3} maxLength={300} />
                </label>
                <label>Autoridad emisora<input required name="autoridadEmisora" minLength={3} maxLength={300}/></label>
                <label>Referencia del documento oficial en el expediente<input required name="referenciaDocumental" minLength={8} maxLength={300}/></label>
                <p>Registra la referencia verificable del documento resguardado; no pegues datos personales ni claves privadas. No se otorgan créditos automáticamente.</p>
              </>
            )}
            {vista === 'certificacion' && (
              <>
                <legend>Catálogo autorizado para certificados</legend>
                <label>
                  Decimales del promedio
                  <input
                    required
                    type="number"
                    min="0"
                    max="8"
                    value={decimales}
                    onChange={(e) => setDecimales(e.target.value)}
                  />
                </label>
                <label>
                  Referencia de autorización
                  <input
                    required
                    minLength={8}
                    maxLength={300}
                    value={fuente}
                    onChange={(e) => setFuente(e.target.value)}
                  />
                </label>
                <label>
                  Asignaturas autorizadas
                  <textarea
                    required
                    rows={8}
                    value={catalogo}
                    onChange={(e) => setCatalogo(e.target.value)}
                  />
                </label>
                <p>
                  Pega cuatro columnas de Excel por materia, en este orden: clave interna, identificador
                  oficial, tipo oficial y créditos.
                </p>
              </>
            )}
            <SoloEdicion><button className="boton" disabled={vista === 'resoluciones' && !alumno}>
              Guardar registro
            </button></SoloEdicion>
          </fieldset>
        </form>
      )}
    </section>
  );
}
