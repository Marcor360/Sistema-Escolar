import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../../api/client';
import { SinEntrega } from './SinEntrega';

vi.mock('../../api/client', () => ({ api: { get: vi.fn() }, mensajeDeError: () => 'Sin conexión' }));
beforeEach(() => vi.mocked(api.get).mockReset());

it('muestra quién falta por entregar', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { datos: [{ id: 1, matricula: 'A1', nombre: 'Ana', apellidoPaterno: 'Paz' }], total: 1 } });
  render(<SinEntrega actividadId={12} />);
  expect(await screen.findByText('A1 · Ana Paz')).toBeTruthy();
  expect(api.get).toHaveBeenCalledWith('/actividades/12/sin-entrega', { params: { pagina: 1, porPagina: 20 } });
});

it('distingue un fallo de un grupo completo', async () => {
  vi.mocked(api.get).mockRejectedValueOnce(new Error('red'));
  const { unmount } = render(<SinEntrega actividadId={12} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Sin conexión');
  unmount();
  vi.mocked(api.get).mockResolvedValue({ data: { datos: [], total: 0 } });
  render(<SinEntrega actividadId={12} />);
  expect(await screen.findByText('Todo el grupo entregó esta actividad.')).toBeTruthy();
});
