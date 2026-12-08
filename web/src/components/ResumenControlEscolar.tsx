import { useEffect, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { Paginador } from './Paginador';
type Preparacion = { carreraId: number; carrera: string; versionPlan: string; total: number; capturadas: number; faltantes: number; inactivas: number; ajenas: number; completa: boolean };
type Resumen = {
  planes: number;
  conDistribucion: number;
  gruposActivos: number;
  clasesSinDocente: number;
  resoluciones: number;
  preparacion?: Preparacion[];
};
export function ResumenControlEscolar({ plantel }: { plantel: string }) {
  const [resumen, setResumen] = useState<Resumen | null>(null),
    [error, setError] = useState(''),
    [ocupado, setOcupado] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [intento, setIntento] = useState(0);
  const ruta = '/academico/control-curricular/planteles/' + plantel;
  useEffect(() => {
    let activo = true;
    setResumen(null);
    setError('');
    setPagina(1);
    api
      .get<Resumen>(ruta + '/resumen')
      .then(({ data }) => {
        if (activo) setResumen(data);
      })
      .catch((e) => {
        if (activo) setError(mensajeDeError(e));
      });
    return () => {
      activo = false;
    };
  }, [ruta, intento]);
  async function descargar() {
    setOcupado(true);
    setError('');
    try {
      const { data } = await api.get(ruta + '/exportacion', { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'academico-plantel-' + plantel + '.xlsx';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="panel">
      <h2>Control Escolar</h2>
      {resumen && (
        <dl>
          {[
            ['Planes activos', resumen.planes],
            ['Planes con distribución', resumen.conDistribucion],
            ['Grupos activos', resumen.gruposActivos],
            ['Clases sin docente', resumen.clasesSinDocente],
            ['Resoluciones de estudios', resumen.resoluciones],
          ].map(([t, v]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {!resumen && !error && <p role="status">Consultando preparación curricular…</p>}
      {error && <p role="alert">{error} <button type="button" onClick={() => setIntento(n => n + 1)}>Reintentar</button></p>}
      {resumen && !Array.isArray(resumen.preparacion) && <p>La versión del servidor aún no proporciona indicadores curriculares.</p>}
      {resumen && Array.isArray(resumen.preparacion) && <section aria-label="Preparación curricular">
        <h3>Preparación curricular de planes publicados</h3>
        <p>Solo incluye mallas operativas del plantel. Completa no significa RVOE o egreso autorizados.</p>
        {resumen.preparacion.length === 0 ? <p>No hay planes publicados para revisar.</p> : <>
          <p>{resumen.preparacion.filter(p => p.completa).length} de {resumen.preparacion.length} planes completos · {resumen.preparacion.reduce((n, p) => n + p.capturadas, 0)} de {resumen.preparacion.reduce((n, p) => n + p.total, 0)} asignaturas distribuidas</p>
          <div className="tabla-contenedor"><table className="tabla">
            <thead><tr><th scope="col">Carrera y plan</th><th scope="col">Capturadas</th><th scope="col">Faltantes</th><th scope="col">Inactivas</th><th scope="col">Ajenas</th><th scope="col">Estado</th></tr></thead>
            <tbody>{resumen.preparacion.slice((pagina - 1) * 10, pagina * 10).map(p => <tr key={p.carreraId}>
              <th scope="row">{p.carrera} · {p.versionPlan}</th><td>{p.capturadas} / {p.total}</td><td>{p.faltantes}</td><td>{p.inactivas}</td><td>{p.ajenas}</td><td>{p.completa ? 'Completa' : 'Pendiente'}</td>
            </tr>)}</tbody>
          </table></div>
          <Paginador pagina={pagina} total={resumen.preparacion.length} porPagina={10} onCambio={setPagina} />
        </>}
      </section>}
      <button disabled={ocupado} onClick={descargar}>
        {ocupado ? 'Generando archivo…' : 'Descargar información académica del plantel (.xlsx)'}
      </button>
    </section>
  );
}
