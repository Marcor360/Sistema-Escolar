import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { HorarioAlumno } from './HorarioAlumno';

vi.mock('../api/client', () => ({ api: { get: vi.fn() }, mensajeDeError: () => 'Error de conexión' }));
vi.mock('./Texto', () => ({ Text: 'Text' }));
vi.mock('../screens/comunes', () => ({ useBase: () => ({}), Tarjeta: 'Tarjeta', ErrorCarga: 'ErrorCarga' }));
vi.mock('../tema-alumno', () => ({ useTemaAlumno: () => ({ colores: {} }) }));
vi.mock('react-native', () => ({ View: 'View', ActivityIndicator: 'ActivityIndicator' }));

let arbol: ReactTestRenderer;
const abrir = () => act(async () => { arbol = create(<HorarioAlumno />); });
const textos = () => arbol.root.findAllByType('Text' as never).map((t) => [t.props.children].flat().join(''));
afterEach(async () => { await act(async () => arbol.unmount()); vi.resetAllMocks(); });

it('agrupa las clases propias por día y omite los días sin clase', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: [
    { id: 1, diaSemana: 1, inicio: '07:00', fin: '08:30', materia: 'Matemáticas', docente: 'Ana Ruiz', salon: 'Aula 1' },
    { id: 2, diaSemana: 3, inicio: '09:00', fin: '10:00', materia: 'Física', docente: null, salon: null },
  ] });
  await abrir();
  expect(api.get).toHaveBeenCalledWith('/horarios/mio');
  expect(textos()).toEqual(['Mi horario', 'Lunes', '07:00 a 08:30', 'Matemáticas', 'Aula 1 · Ana Ruiz', 'Miércoles', '09:00 a 10:00', 'Física']);
});

it('avisa cuando no hay horario publicado', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: [] });
  await abrir();
  expect(textos()).toContain('Tu escuela todavía no publica el horario de tus clases.');
});

it('permite reintentar después de un error', async () => {
  vi.mocked(api.get).mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce({ data: [] });
  await abrir();
  await act(async () => arbol.root.findByType('ErrorCarga' as never).props.reintentar());
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(textos()).toContain('Tu escuela todavía no publica el horario de tus clases.');
});
