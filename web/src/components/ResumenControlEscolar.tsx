import { useEffect, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
type Resumen = {
  planes: number;
  conDistribucion: number;
  gruposActivos: number;
  clasesSinDocente: number;
  resoluciones: number;
};
export function ResumenControlEscolar({ plantel }: { plantel: string }) {
  const [resumen, setResumen] = useState<Resumen | null>(null),
    [error, setError] = useState(''),
    [ocupado, setOcupado] = useState(false);
  const ruta = '/academico/control-curricular/planteles/' + plantel;
  useEffect(() => {
    let activo = true;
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
  }, [ruta]);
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
      {error && <p role="alert">{error}</p>}
      <button disabled={ocupado} onClick={descargar}>
        {ocupado ? 'Generando archivo…' : 'Descargar información académica del plantel (.xlsx)'}
      </button>
    </section>
  );
}
