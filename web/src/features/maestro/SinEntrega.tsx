import { useEffect, useState } from 'react';
import { api, mensajeDeError } from '../../api/client';
import { Paginador } from '../../components/Paginador';

interface AlumnoPendiente { id: number; matricula: string; nombre: string; apellidoPaterno: string }

/** Alumnos de la clase que todavía no entregan la actividad. */
export function SinEntrega({ actividadId }: { actividadId: number }) {
  const [pagina, setPagina] = useState(1);
  const [alumnos, setAlumnos] = useState<AlumnoPendiente[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    setError('');
    api.get<{ datos: AlumnoPendiente[]; total: number }>(`/actividades/${actividadId}/sin-entrega`, {
      params: { pagina, porPagina: 20 },
    }).then(({ data }) => {
      if (!vigente) return;
      setAlumnos(data.datos);
      setTotal(data.total);
    }).catch((e) => { if (vigente) setError(mensajeDeError(e)); });
    return () => { vigente = false; };
  }, [actividadId, pagina]);

  if (error) return <p role="alert">No se pudo consultar quién falta por entregar. {error}</p>;
  if (total === null) return <p role="status">Consultando quién falta por entregar…</p>;
  if (total === 0) return <p>Todo el grupo entregó esta actividad.</p>;
  return (
    <section aria-label="Alumnos sin entrega">
      <h3>Sin entregar: {total}</h3>
      <Paginador total={total} pagina={pagina} porPagina={20} onCambio={setPagina} />
      <ul>
        {alumnos.map((a) => <li key={a.id}>{a.matricula} · {a.nombre} {a.apellidoPaterno}</li>)}
      </ul>
    </section>
  );
}
