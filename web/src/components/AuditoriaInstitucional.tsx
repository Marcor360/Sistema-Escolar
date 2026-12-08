import { useEffect, useState } from 'react';
import { api, mensajeDeError } from '../api/client';
import { Paginador } from './Paginador';
type Evento = { id: number; accion: string; usuarioId: number; fecha: string; detalle: string };
export function AuditoriaInstitucional() {
  const [pagina, setPagina] = useState(0),
    [total, setTotal] = useState(0),
    [datos, setDatos] = useState<Evento[]>([]),
    [error, setError] = useState('');
  useEffect(() => {
    if (!pagina) return;
    let activo = true;
    setError('');
    api
      .get('/academico/control-curricular/auditoria', { params: { pagina, porPagina: 10 } })
      .then(({ data }) => {
        if (activo) {
          setDatos(data.datos);
          setTotal(data.total);
        }
      })
      .catch((e) => {
        if (activo) setError(mensajeDeError(e));
      });
    return () => {
      activo = false;
    };
  }, [pagina]);
  return (
    <section>
      <button onClick={() => setPagina(pagina ? 0 : 1)}>Auditoría de importaciones y Control Escolar</button>
      {pagina > 0 && (
        <>
          {error && <p role="alert">{error}</p>}
          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Usuario</th>
                <th>Acción</th>
                <th>Detalle del evento</th>
              </tr>
            </thead>
            <tbody>
              {datos.map((e) => (
                <tr key={e.id}>
                  <td>{new Date(e.fecha).toLocaleString('es-MX')}</td>
                  <td>{e.usuarioId}</td>
                  <td>{e.accion}</td>
                  <td>{e.detalle}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Paginador pagina={pagina} total={total} porPagina={10} onCambio={setPagina} />
        </>
      )}
    </section>
  );
}
