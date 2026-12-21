import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Campana } from './Campana';
import { api } from '../api/client';

const aviso = { id: 3, titulo: 'Aviso de prueba', mensaje: 'Contenido', tipo: 'ACADEMICA', leida: false, createdAt: '2026-12-01T12:00:00Z' };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('muestra el contador global, consulta páginas y filtra desde la primera', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { datos: [aviso], total: 25, pagina: 1, porPagina: 10, noLeidas: 125 } });
  render(<Campana />);
  const boton = await screen.findByRole('button', { name: 'Notificaciones: 125 sin leer' });
  fireEvent.click(boton);
  await screen.findByText('Aviso de prueba');
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('/notificaciones/mias/listado', { params: { estado: 'TODAS', pagina: 2, porPagina: 10 } }));
  fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'NO_LEIDAS' } });
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('/notificaciones/mias/listado', { params: { estado: 'NO_LEIDAS', pagina: 1, porPagina: 10 } }));
  fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'ACADEMICA' } });
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('/notificaciones/mias/listado', { params: { estado: 'NO_LEIDAS', tipo: 'ACADEMICA', pagina: 1, porPagina: 10 } }));
  fireEvent.keyDown(screen.getByRole('region', { name: 'Avisos informativos' }), { key: 'Escape' });
  expect(screen.queryByRole('region', { name: 'Avisos informativos' })).toBeNull();
  expect(document.activeElement).toBe(boton);
});

it('marca y revalida sin alterar otros avisos', async () => {
  let leida = false;
  vi.spyOn(api, 'get').mockImplementation(async () => ({ data: { datos: [{ ...aviso, leida }], total: 1, pagina: 1, porPagina: 10, noLeidas: leida ? 0 : 1 } }));
  const patch = vi.spyOn(api, 'patch').mockImplementation(async () => { leida = true; return { data: { ok: true } }; });
  render(<Campana />);
  fireEvent.click(await screen.findByRole('button', { name: 'Notificaciones: 1 sin leer' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Marcar como leído: Aviso de prueba' }));
  await waitFor(() => expect(patch).toHaveBeenCalledWith('/notificaciones/3/leer'));
  await waitFor(() => expect(screen.queryByRole('button', { name: /Marcar como leído:/ })).toBeNull());
  expect(screen.getByRole('button', { name: 'Notificaciones' })).toBeTruthy();
});

it('permite reintentar un fallo de consulta sin presentar un vacío falso', async () => {
  const get = vi.spyOn(api, 'get').mockRejectedValue(new Error('Sin red'));
  render(<Campana />);
  fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }));
  await screen.findByRole('alert');
  expect(screen.queryByText('No hay avisos con estos filtros.')).toBeNull();
  get.mockResolvedValue({ data: { datos: [], total: 0, pagina: 1, porPagina: 10, noLeidas: 0 } });
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await screen.findByText('No hay avisos con estos filtros.');
});
