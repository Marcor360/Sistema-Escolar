import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { SoloConsulta } from '../auth/SoloConsulta';
import DocumentosPage from './Documentos';
import VerificarDocumentoPage from './VerificarDocumento';

const emitido = { id: 5, folio: 'CE-000005', tipo: 'CONSTANCIA', emitidoEn: '2026-12-30T12:00:00Z', canceladoEn: null };
const alumno = { id: 2, matricula: 'A-2', usuario: { nombre: 'Eva', apellidoPaterno: 'Luna', apellidoMaterno: 'Paz' } };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const abrirAlumno = async (consulta = false) => {
  vi.spyOn(api, 'get').mockImplementation(async (ruta) => ({ data: ruta === '/alumnos' ? { datos: [alumno], total: 1 } : [emitido] }));
  render(<MemoryRouter><SoloConsulta activa={consulta}><DocumentosPage /></SoloConsulta></MemoryRouter>);
  await screen.findByText('A-2 · Eva Luna Paz');
  fireEvent.change(screen.getByLabelText('Alumno'), { target: { value: '2' } });
  await screen.findByText('CE-000005');
};
const verificar = () => render(
  <MemoryRouter initialEntries={['/verificar/abc']}><Routes><Route path="/verificar/:codigo" element={<VerificarDocumentoPage />} /></Routes></MemoryRouter>,
);

it('emite el documento elegido y muestra por qué no se pudo', async () => {
  await abrirAlumno();
  const post = vi.spyOn(api, 'post')
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 409, data: { message: 'Sin calificaciones definitivas' } } })
    .mockResolvedValueOnce({ data: { ...emitido, folio: 'KA-000006' } });
  fireEvent.click(screen.getByText('Emitir kárdex'));
  await screen.findByText('Sin calificaciones definitivas');
  fireEvent.click(screen.getByText('Emitir kárdex'));
  await screen.findByText('Documento emitido con folio KA-000006.');
  expect(post).toHaveBeenLastCalledWith('/documentos', { alumnoId: 2, tipo: 'KARDEX' });
});

it('en modo consulta solo permite descargar', async () => {
  await abrirAlumno(true);
  expect(screen.getByLabelText('Descargar CE-000005')).toBeTruthy();
  expect(screen.queryByText('Emitir constancia')).toBeNull();
  expect(screen.queryByLabelText('Cancelar CE-000005')).toBeNull();
});

it('cancela con motivo', async () => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; };
  await abrirAlumno();
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} });
  fireEvent.click(screen.getByLabelText('Cancelar CE-000005'));
  fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Nombre incorrecto' } });
  fireEvent.submit(screen.getByLabelText('Motivo').closest('form')!);
  await waitFor(() => expect(post).toHaveBeenCalledWith('/documentos/5/cancelar', { motivo: 'Nombre incorrecto' }));
});

const verificacion = { ...emitido, titulo: 'Kárdex de calificaciones', institucion: 'IUA', plantel: 'Centro', alumno: 'Eva Luna Paz', plan: null, materias: 3, promedio: 9 };
it.each([[null, 'Documento auténtico.'], ['2026-12-31T12:00:00Z', 'Documento cancelado']])('la página pública distingue válido y cancelado', async (canceladoEn, texto) => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { ...verificacion, canceladoEn } });
  verificar();
  await screen.findByText(texto);
  expect(screen.getByText('9.00')).toBeTruthy();
  expect(screen.queryByText('Plan de estudios')).toBeNull();
});

it('un código inexistente no se confunde con una falla de conexión', async () => {
  const get = vi.spyOn(api, 'get').mockRejectedValueOnce({ isAxiosError: true, response: { status: 404, data: {} } });
  verificar();
  await screen.findByText('Documento no encontrado.');
  cleanup();
  get.mockRejectedValueOnce({ isAxiosError: true, message: 'Network Error' });
  verificar();
  await screen.findByText('Reintentar');
  expect(screen.queryByText('Documento no encontrado.')).toBeNull();
});
