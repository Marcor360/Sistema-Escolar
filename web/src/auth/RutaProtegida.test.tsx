import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';
import { RutaProtegida } from './RutaProtegida';
import { SoloEdicion } from './SoloConsulta';
import { api } from '../api/client';

function ContenidoPrueba() {
  const { cargando, errorInicio } = useAuth();
  if (cargando) return <p>Cargando sesión</p>;
  if (errorInicio) return <p>No se pudo comprobar tu sesión</p>;
  return (
    <Routes>
      <Route path="/" element={<p>Inicio autorizado</p>} />
      <Route element={<RutaProtegida roles={['FINANZAS']} />}>
        <Route path="/finanzas" element={<><p>Panel financiero</p><SoloEdicion><button>Registrar pago</button></SoloEdicion></>} />
      </Route>
      <Route element={<RutaProtegida soloEdicion roles={['FINANZAS']} />}>
        <Route path="/finanzas/reinscribir" element={<p>Reinscripción</p>} />
      </Route>
    </Routes>
  );
}

function mostrarRuta(roles: string[], rolesServidor = roles, error?: unknown, ruta = '/finanzas', extra: object = {}) {
  localStorage.setItem('token', 'token-de-prueba');
  localStorage.setItem('sesion', JSON.stringify({
    sub: 1, email: 'persona@example.invalid', nombre: 'Persona', roles,
  }));
  vi.spyOn(api, 'post').mockResolvedValue({ data: { accessToken: 'token-renovado' } });
  const respuesta = vi.spyOn(api, 'get');
  if (error) respuesta.mockRejectedValue(error);
  else respuesta.mockResolvedValue({ data: {
    id: 1, email: 'persona@example.invalid', nombreCompleto: 'Persona',
    roles: rolesServidor.map((clave) => ({ clave })), ...extra,
  } });
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[ruta]}>
        <ContenidoPrueba />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('RutaProtegida', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

  it('deja entrar a FINANZAS en su panel', async () => {
    mostrarRuta(['FINANZAS']);
    expect(await screen.findByText('Panel financiero')).toBeTruthy();
  });

  it('muestra a DIRECTOR la consulta sin acciones y conserva las de FINANZAS', async () => {
    const { unmount } = mostrarRuta(['DIRECTOR']);
    expect(await screen.findByText('Panel financiero')).toBeTruthy();
    expect(screen.getByRole('note').textContent).toContain('sin modificarla');
    expect(screen.queryByRole('button', { name: 'Registrar pago' })).toBeNull();
    unmount();
    mostrarRuta(['DIRECTOR', 'FINANZAS']);
    expect(await screen.findByRole('button', { name: 'Registrar pago' })).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('no abre a DIRECTOR pantallas que solo sirven para modificar', async () => {
    mostrarRuta(['DIRECTOR'], undefined, undefined, '/finanzas/reinscribir');
    expect(await screen.findByText('Inicio autorizado')).toBeTruthy();
  });

  it('exige activar la verificación en dos pasos antes de mostrar el sistema', async () => {
    mostrarRuta(['FINANZAS'], undefined, undefined, '/finanzas', { segundoFactorPendiente: true });
    expect(await screen.findByRole('heading', { name: 'Activa la verificación en dos pasos' })).toBeTruthy();
    expect(screen.queryByText('Panel financiero')).toBeNull();
  });

  it('redirige a quien no tiene el rol requerido', async () => {
    mostrarRuta(['MAESTRO']);
    expect(await screen.findByText('Inicio autorizado')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Panel financiero')).toBeNull());
  });

  it('conserva acceso global para SUPERADMIN', async () => {
    mostrarRuta(['SUPERADMIN']);
    expect(await screen.findByText('Panel financiero')).toBeTruthy();
  });

  it('actualiza permisos guardados cuando cambian los roles en el servidor', async () => {
    mostrarRuta(['FINANZAS'], ['MAESTRO']);
    expect(await screen.findByText('Inicio autorizado')).toBeTruthy();
    expect(screen.queryByText('Panel financiero')).toBeNull();
    expect(localStorage.getItem('sesion')).toBeNull();
  });

  it('descarta una sesión revocada al recibir 401', async () => {
    mostrarRuta(['FINANZAS'], ['FINANZAS'], { response: { status: 401 } });
    await waitFor(() => expect(localStorage.getItem('token')).toBeNull());
    expect(localStorage.getItem('sesion')).toBeNull();
    expect(screen.queryByText('Panel financiero')).toBeNull();
  });

  it('no usa roles guardados si no puede comprobar la sesión', async () => {
    mostrarRuta(['FINANZAS'], ['FINANZAS'], new Error('Red no disponible'));
    expect(await screen.findByText('No se pudo comprobar tu sesión')).toBeTruthy();
    expect(localStorage.getItem('sesion')).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(screen.queryByText('Panel financiero')).toBeNull();
  });
});
