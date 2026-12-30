import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import HorariosPage from './Horarios';

const auth = vi.hoisted(() => ({ roles: ['ADMINISTRATIVO'] }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ sesion: auth }) }));

const sesion = { id: 8, grupoMateriaId: 3, diaSemana: 1, inicio: '07:00', fin: '08:30', materia: 'Matemáticas', grupo: '1A', docente: 'Ana Ruiz', salonId: 5, salon: 'Aula 1' };
const respuestas: Record<string, unknown> = {
  '/horarios/mio': [sesion],
  '/academico/grupos': { datos: [{ id: 2, nombre: '1A', ciclo: { clave: '2026' }, plantel: { id: 4, nombre: 'Centro' } }], total: 1 },
  '/academico/grupos/2/materias': [{ id: 3, materia: { nombre: 'Matemáticas' }, docente: { usuario: { nombre: 'Ana', apellidoPaterno: 'Ruiz' } } }],
  '/horarios': [sesion],
  '/horarios/salones': [{ id: 5, nombre: 'Aula 1', capacidad: 30, activo: true }, { id: 6, nombre: 'Aula cerrada', capacidad: null, activo: false }],
};
beforeEach(() => { vi.spyOn(api, 'get').mockImplementation(async (ruta) => ({ data: respuestas[ruta] })); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); auth.roles = ['ADMINISTRATIVO']; });

const abrir = () => render(<MemoryRouter><HorariosPage /></MemoryRouter>);
const abrirGrupo = async () => {
  abrir();
  await screen.findByText('Centro · 2026 · 1A');
  fireEvent.change(screen.getByLabelText('Grupo'), { target: { value: '2' } });
  await screen.findByLabelText('Clase');
};
const llenar = (campos: Record<string, string>) =>
  Object.entries(campos).forEach(([etiqueta, value]) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } }));

it.each([['MAESTRO', 'Grupo 1A'], ['ALUMNO', 'Ana Ruiz']])('%s consulta solo su horario, sin controles de captura', async (rol, dato) => {
  auth.roles = [rol];
  abrir();
  expect(within(await screen.findByRole('region', { name: 'Lunes' })).getByText(dato)).toBeTruthy();
  expect(vi.mocked(api.get).mock.calls.every(([ruta]) => ruta === '/horarios/mio')).toBe(true);
  expect(screen.queryByText('Horario por grupo')).toBeNull();
});

it('Superadmin administra sin pedir un horario propio', async () => {
  auth.roles = ['SUPERADMIN'];
  abrir();
  await screen.findByText('Centro · 2026 · 1A');
  expect(vi.mocked(api.get).mock.calls.some(([ruta]) => ruta === '/horarios/mio')).toBe(false);
});

it('agrega una clase, ofrece solo salones activos y conserva la captura cuando hay choque', async () => {
  await abrirGrupo();
  expect(within(screen.getByLabelText('Salón (opcional)')).queryByText('Aula cerrada')).toBeNull();
  llenar({ Clase: '3', Día: '2', Inicio: '09:00', Fin: '10:00', 'Salón (opcional)': '5' });
  const mensaje = 'Choque de horario en el salón: Física (2B), martes de 09:00 a 10:00';
  const post = vi.spyOn(api, 'post')
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 409, data: { message: mensaje } } })
    .mockResolvedValueOnce({ data: sesion });
  fireEvent.click(screen.getByText('Agregar al horario'));
  await screen.findByText(mensaje);
  expect((screen.getByLabelText('Inicio') as HTMLInputElement).value).toBe('09:00');
  fireEvent.click(screen.getByText('Agregar al horario'));
  await screen.findByText('Clase agregada al horario.');
  expect(post).toHaveBeenLastCalledWith('/horarios', { grupoMateriaId: 3, diaSemana: 2, inicio: '09:00', fin: '10:00', salonId: 5 });
});

it('edita la misma sesión con sus datos cargados', async () => {
  await abrirGrupo();
  const put = vi.spyOn(api, 'put').mockResolvedValue({ data: sesion });
  fireEvent.click(screen.getByLabelText('Editar Matemáticas, Lunes 07:00'));
  llenar({ Fin: '09:00', 'Salón (opcional)': '' });
  fireEvent.click(screen.getByText('Guardar cambios'));
  await waitFor(() => expect(put).toHaveBeenCalledWith('/horarios/8', { grupoMateriaId: 3, diaSemana: 1, inicio: '07:00', fin: '09:00', salonId: null }));
});

it('registra y desactiva salones del plantel del grupo', async () => {
  await abrirGrupo();
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} }), patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: {} });
  llenar({ 'Nombre del salón': ' Laboratorio ' });
  fireEvent.click(screen.getByText('Agregar salón'));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/horarios/salones', { nombre: 'Laboratorio', capacidad: null, plantelId: 4 }));
  await waitFor(() => expect((screen.getByLabelText('Desactivar Aula 1') as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByLabelText('Desactivar Aula 1'));
  await waitFor(() => expect(patch).toHaveBeenCalledWith('/horarios/salones/5', { activo: false }));
});

it.each([[['DIRECTOR']], [['DIRECTOR', 'MAESTRO']]])('%s consulta los grupos sin controles de captura', async (roles) => {
  auth.roles = roles;
  abrir();
  await screen.findByText('Centro · 2026 · 1A');
  fireEvent.change(screen.getByLabelText('Grupo'), { target: { value: '2' } });
  await screen.findByText('Semana del grupo 1A');
  expect(screen.queryByText('Agregar al horario')).toBeNull();
  expect(screen.queryByText('Agregar salón')).toBeNull();
  expect(screen.queryByText('Editar')).toBeNull();
});
