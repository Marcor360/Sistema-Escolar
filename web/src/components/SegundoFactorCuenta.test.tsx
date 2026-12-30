import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { SegundoFactorCuenta } from './SegundoFactorCuenta';

const estado = { disponible: true, obligatorio: false, activo: false, codigosRestantes: 0 };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('no aparece si el servidor no tiene configurada la verificación', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { ...estado, disponible: false } });
  const { container } = render(<SegundoFactorCuenta />);
  await waitFor(() => expect(get).toHaveBeenCalledOnce());
  expect(container.textContent).toBe('');
});

it('activa con contraseña, QR o clave manual y exige guardar los códigos', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: estado });
  const post = vi.spyOn(api, 'post')
    .mockResolvedValueOnce({ data: { secreto: 'ABCDEFGH', uri: 'otpauth://totp/Escuela:prueba?secret=ABCDEFGH' } })
    .mockResolvedValueOnce({ data: { codigos: ['AAAAA-BBBBB', 'CCCCC-DDDDD'] } });
  render(<SegundoFactorCuenta />);
  fireEvent.click(await screen.findByRole('button', { name: 'Activar verificación' }));
  fireEvent.change(screen.getByLabelText('Confirma tu contraseña'), { target: { value: 'Clave_Segura_42!' } });
  fireEvent.click(screen.getByRole('button', { name: 'Configurar aplicación' }));
  expect(await screen.findByRole('img', { name: /Código QR/ })).toBeTruthy();
  expect(screen.getByText('ABCD EFGH')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Código de verificación'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Activar verificación' }));
  expect(await screen.findByText('AAAAA-BBBBB')).toBeTruthy();
  expect(post.mock.calls).toEqual([
    ['/auth/segundo-factor/iniciar', { password: 'Clave_Segura_42!' }],
    ['/auth/segundo-factor/activar', { codigo: '123456' }],
  ]);
  const continuar = screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement;
  expect(continuar.disabled).toBe(true);
  get.mockResolvedValue({ data: { ...estado, activo: true, codigosRestantes: 10 } });
  fireEvent.click(screen.getByLabelText('Ya guardé mis códigos en un lugar seguro'));
  fireEvent.click(continuar);
  expect(await screen.findByText('Activa')).toBeTruthy();
  expect(screen.queryByText('AAAAA-BBBBB')).toBeNull();
});

it('al cambiar de teléfono con rol obligatorio pide vincular otro enseguida', async () => {
  vi.spyOn(api, 'get').mockResolvedValueOnce({ data: { ...estado, obligatorio: true, activo: true, codigosRestantes: 8 } })
    .mockResolvedValue({ data: { ...estado, obligatorio: true } });
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} });
  render(<SegundoFactorCuenta />);
  fireEvent.click(await screen.findByRole('button', { name: 'Cambiar de teléfono' }));
  fireEvent.change(screen.getByLabelText('Confirma tu contraseña'), { target: { value: 'Clave_Segura_42!' } });
  fireEvent.change(screen.getByLabelText('Código de verificación'), { target: { value: '654321' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  expect(await screen.findByRole('button', { name: 'Configurar aplicación' })).toBeTruthy();
  expect(post).toHaveBeenCalledWith('/auth/segundo-factor/desactivar', { password: 'Clave_Segura_42!', codigo: '654321' });
});
