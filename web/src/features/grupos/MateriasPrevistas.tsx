import { useEffect, useState } from 'react';
import { api, mensajeDeError } from '../../api/client';

export function MateriasPrevistas({ periodoId }: { periodoId: string }) {
  const [materias, setMaterias] = useState<string[] | null>(null),
    [error, setError] = useState('');
  useEffect(() => {
    let vigente = true;
    api
      .get<{ nombre: string; id: number }[]>(
        '/academico/catalogos/periodos/' + periodoId + '/materias-previstas',
      )
      .then(({ data }) => {
        if (vigente) setMaterias(data.map((m) => m.nombre));
      })
      .catch((err) => {
        if (vigente) setError(mensajeDeError(err));
      });
    return () => {
      vigente = false;
    };
  }, [periodoId]);
  return (
    <section aria-label="Materias del periodo">
      <strong>Materias obligatorias del grupo</strong>
      {error ? (
        <p role="alert">{error}</p>
      ) : materias === null ? (
        <p>Cargando…</p>
      ) : materias.length ? (
        <ul>
          {materias.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      ) : (
        <p>Sin materias obligatorias configuradas para este periodo.</p>
      )}
    </section>
  );
}
