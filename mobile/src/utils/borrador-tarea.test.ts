import { afterEach, expect, it, vi } from 'vitest';
import { guardarBorrador, leerBorrador } from './borrador-tarea';
import { guardarRutaAlumno, leerRutaAlumno } from './ruta-alumno';
import type { NavigationState } from '@react-navigation/native';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('recupera tarea y texto solo para la misma cuenta y caduca el borrador', async () => {
  const memoria = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memoria.get(k) ?? null,
    setItem: (k: string, v: string) => memoria.set(k, v),
    removeItem: (k: string) => memoria.delete(k),
  });
  vi.useFakeTimers();
  const estado = {
    index: 0,
    routes: [
      {
        name: 'Materias',
        state: { index: 0, routes: [{ name: 'MisTareas', params: { pagina: 2, tareaId: 7 } }] },
      },
    ],
  };
  await guardarRutaAlumno(1, estado as NavigationState);
  await guardarBorrador(1, 7, { respuesta: 'Ensayo' });
  expect(await leerRutaAlumno(2)).toBeUndefined();
  expect(await leerBorrador(2, 7)).toBeNull();
  expect(await leerBorrador(1, 8)).toBeNull();
  expect(await leerRutaAlumno(1)).toMatchObject({
    routes: [
      {
        state: {
          index: 1,
          routes: [{ name: 'MisMaterias' }, { name: 'MisTareas', params: { pagina: 2, tareaId: 7 } }],
        },
      },
    ],
  });
  expect(await leerBorrador(1, 7)).toEqual({ respuesta: 'Ensayo' });
  vi.advanceTimersByTime(86400000);
  expect(await leerBorrador(1, 7)).toBeNull();
});
