import { MemoryRouter } from 'react-router-dom';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import AlumnosPage from './Alumnos';
import { ModuloTrabajo } from '../components/ModuloTrabajo';
import { Routes, Route, useLocation } from 'react-router-dom';

const contexto = vi.hoisted(() => ({ gestionar: false }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ tieneRol: () => contexto.gestionar }) }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); contexto.gestionar = false; });
function pendiente() {
  let resolver!: (value: { data: ReturnType<typeof resultado> }) => void;
  let rechazar!: (reason: Error) => void;
  const promesa = new Promise<{ data: ReturnType<typeof resultado> }>((resolve, reject) => {
    resolver = resolve; rechazar = reject;
  });
  return { promesa, resolver, rechazar };
}
function resultado(matricula: string) {
  return { datos: [{ id: 1, matricula, estatus: 'ACTIVO', usuario: {
    nombre: 'Alumno QA', apellidoPaterno: 'Prueba', email: 'qa@example.test',
  }, plantel: { id: 1, nombre: 'Plantel QA' } }], total: 1, pagina: 1, porPagina: 20 };
}
function buscar(termino: string) {
  const campo = screen.getByLabelText('Buscar por matrícula o nombre');
  fireEvent.change(campo, { target: { value: termino } });
  fireEvent.keyDown(campo, { key: 'Enter' });
}

it('una búsqueda lenta no reemplaza los resultados de la búsqueda más reciente', async () => {
  const anterior = pendiente(); const reciente = pendiente();
  vi.spyOn(api, 'get').mockImplementation((url, config) => {
    if (url !== '/alumnos') return Promise.resolve({ data: [] });
    const termino = (config?.params as { buscar?: string } | undefined)?.buscar;
    return termino === 'ANTERIOR' ? anterior.promesa : termino === 'RECIENTE'
      ? reciente.promesa : Promise.resolve({ data: resultado('INICIAL') });
  });
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>); await screen.findByText('INICIAL');
  buscar('ANTERIOR'); buscar('RECIENTE');
  await act(async () => { reciente.resolver({ data: resultado('RECIENTE') }); });
  expect(screen.getByText('RECIENTE')).toBeTruthy();
  await act(async () => { anterior.resolver({ data: resultado('ANTERIOR') }); });
  expect(screen.queryByText('ANTERIOR')).toBeNull();
  expect(screen.getByText('RECIENTE')).toBeTruthy();
  expect(screen.getByRole('table').getAttribute('aria-busy')).toBe('false');
});

it('un error tardío no borra el estado de carga ni muestra errores de una búsqueda antigua', async () => {
  const anterior = pendiente(); const reciente = pendiente();
  vi.spyOn(api, 'get').mockImplementation((url, config) => url !== '/alumnos'
    ? Promise.resolve({ data: [] }) : (config?.params as { buscar?: string } | undefined)?.buscar === 'RECIENTE'
      ? reciente.promesa : anterior.promesa);
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>);
  buscar('RECIENTE');
  await act(async () => { anterior.rechazar(new Error('Fallo antiguo')); });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('table').getAttribute('aria-busy')).toBe('true');
  await act(async () => { reciente.resolver({ data: resultado('RECIENTE') }); });
  expect(screen.getByText('RECIENTE')).toBeTruthy();
  expect(screen.getByRole('table').getAttribute('aria-busy')).toBe('false');
});

it('muestra el error de la búsqueda vigente y permite reintentar', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url !== '/alumnos') return { data: [] };
    throw new Error('Sin conexión');
  });
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>); await screen.findByRole('alert');
  await waitFor(() => expect((screen.getByRole('button', { name: /^Buscar$/ }) as HTMLButtonElement).disabled).toBe(false));
  get.mockResolvedValue({ data: resultado('RECUPERADO') });
  buscar('RECUPERADO');
  await screen.findByText('RECUPERADO');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('al volver a la página usa una solicitud nueva aunque la anterior siga pendiente', async () => {
  const anterior = pendiente();
  const get = vi.spyOn(api, 'get').mockImplementation((url) => url === '/alumnos'
    ? anterior.promesa : Promise.resolve({ data: [] }));
  const vista = render(<MemoryRouter><AlumnosPage /></MemoryRouter>); vista.unmount();
  get.mockImplementation(async (url) => ({ data: url === '/alumnos' ? resultado('NUEVO') : [] }));
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>); await screen.findByText('NUEVO');
  await act(async () => { anterior.resolver({ data: resultado('ANTIGUO') }); });
  expect(screen.queryByText('ANTIGUO')).toBeNull();
  expect(screen.getByText('NUEVO')).toBeTruthy();
});


it('la página siguiente conserva los filtros aplicados aunque haya cambios sin buscar', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/planteles/mios') return { data: [
      { id: 1, nombre: 'Plantel Uno' },
      { id: 2, nombre: 'Plantel Dos' },
    ] };
    const params = (config?.params ?? {}) as { pagina?: number; buscar?: string; plantelId?: string };
    return { data: { ...resultado(params.buscar || 'INICIAL'), total: 45, pagina: params.pagina ?? 1 } };
  });
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>);
  await screen.findByText('INICIAL');

  fireEvent.change(screen.getByLabelText('Filtrar por plantel'), { target: { value: '1' } });
  buscar('APLICADO');
  await screen.findByText('APLICADO');

  fireEvent.change(screen.getByLabelText('Buscar por matrícula o nombre'), { target: { value: 'BORRADOR' } });
  fireEvent.change(screen.getByLabelText('Filtrar por plantel'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ir a la página siguiente' }));

  await waitFor(() => expect(get).toHaveBeenLastCalledWith('/alumnos', {
    params: { pagina: 2, buscar: 'APLICADO', plantelId: '1', vista: 'REGULARES' },
  }));
  expect(screen.getByText('APLICADO')).toBeTruthy();
});

it('una mutación pendiente refresca los filtros vigentes, sin restaurar la búsqueda anterior', async () => {
  contexto.gestionar = true;
  const get = vi.spyOn(api, 'get').mockImplementation(async (url, config) => ({ data: url === '/alumnos'
    ? resultado((config?.params as { buscar?: string })?.buscar || 'INICIAL') : [] }));
  const guardado = pendiente();
  vi.spyOn(api, 'post').mockReturnValue(guardado.promesa);
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>); await screen.findByText('INICIAL');
  buscar('ANTERIOR'); await screen.findByText('ANTERIOR');
  fireEvent.submit(screen.getByLabelText('Matrícula *').closest('form')!);
  buscar('VIGENTE'); await screen.findByText('VIGENTE');
  await act(async () => { guardado.resolver({ data: resultado('CREADO') }); });
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('/alumnos', { params: { pagina: 1, buscar: 'VIGENTE', vista: 'REGULARES' } }));
  expect(screen.getByText('VIGENTE')).toBeTruthy();
});

it('limpiar descarta el filtro aplicado y los cambios que todavía no se buscaron', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url, config) => ({ data: url === '/alumnos'
    ? resultado((config?.params as { buscar?: string })?.buscar || 'TODOS') : [] }));
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>); await screen.findByText('TODOS');
  buscar('APLICADO'); await screen.findByText('APLICADO');
  fireEvent.change(screen.getByLabelText('Buscar por matrícula o nombre'), { target: { value: 'BORRADOR' } });
  fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
  await screen.findByText('TODOS');
  expect(get).toHaveBeenLastCalledWith('/alumnos', { params: { pagina: 1, vista: 'REGULARES' } });
  expect((screen.getByLabelText('Buscar por matrícula o nombre') as HTMLInputElement).value).toBe('');
  expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).toBeNull();
});

it('tras registrar un alumno ofrece continuar con apertura de cartera y no con Grupos', async () => {
  contexto.gestionar = true;
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({ data: url === '/alumnos' ? resultado('IUA-001') : [{ id: 1, nombre: 'Plantel QA' }] }));
  vi.spyOn(api, 'post').mockResolvedValue({ data: { id: 8 } });
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>);
  await screen.findByText('IUA-001');
  fireEvent.change(screen.getByLabelText('Matrícula *'), { target: { value: 'IUA-002' } });
  fireEvent.change(screen.getByLabelText('Nombre *'), { target: { value: 'Ana' } });
  fireEvent.change(screen.getByLabelText('Primer apellido *'), { target: { value: 'Prueba' } });
  fireEvent.change(screen.getByLabelText('Segundo apellido *'), { target: { value: 'Escolar' } });
  fireEvent.submit(screen.getByLabelText('Matrícula *').closest('form')!);
  const enlace = await screen.findByRole('link', { name: 'Continuar con apertura de cartera' });
  expect(enlace.getAttribute('href')).toBe('/apertura-cartera/nueva');
  expect(screen.queryByRole('link', { name: /Ir a Grupos para inscribir/ })).toBeNull();
});

it.each(['respuesta', 'error'])('ignora %s de notas después de cerrar el historial', async (tipo) => {
  contexto.gestionar = true;
  let resolver!: (value: unknown) => void;
  let rechazar!: (error: Error) => void;
  const lenta = new Promise((resolve, reject) => { resolver = resolve; rechazar = reject; });
  vi.spyOn(api, 'get').mockImplementation((url) => {
    if (url.startsWith('/calificaciones/alumno/')) return lenta as ReturnType<typeof api.get>;
    if (url.endsWith('/historial/listado')) return Promise.resolve({ data: { datos: [{ id: 8, grupo: { id: 2, nombre: 'Grupo QA', ciclo: { id: 3, nombre: '2026' }, plantel: { nombre: 'Centro' } } }], total: 1, pagina: 1, porPagina: 10 } });
    return Promise.resolve({ data: url === '/alumnos' ? resultado('QA') : [] });
  });
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Historial y boleta' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver calificaciones' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar historial' }));
  await act(async () => { if (tipo === 'error') rechazar(new Error('Error obsoleto')); else resolver({ data: [{ id: 1, grupoMateria: { grupo: { id: 2 }, materia: { nombre: 'Nota obsoleta' } } }] }); });
  expect(screen.queryByText('Nota obsoleta')).toBeNull();
  expect(screen.queryByText('Error obsoleto')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Historial y boleta' }));
  await screen.findByRole('button', { name: 'Ver calificaciones' });
  expect(screen.queryByRole('table', { name: 'Calificaciones de la inscripción' })).toBeNull();
  expect(screen.queryByText('Nota obsoleta')).toBeNull();
});

it('no muestra notas de un alumno después de abrir otro expediente', async () => {
  contexto.gestionar = true;
  let resolver!: (value: unknown) => void;
  const lenta = new Promise(resolve => { resolver = resolve; });
  vi.spyOn(api, 'get').mockImplementation(url => {
    if (url.startsWith('/calificaciones/alumno/')) return lenta as ReturnType<typeof api.get>;
    if (url.endsWith('/historial/listado')) return Promise.resolve({ data: { datos: [{ id: 8, grupo: { id: 2, nombre: 'Grupo QA', ciclo: { id: 3, nombre: '2026' }, plantel: { nombre: 'Centro' } } }], total: 1, pagina: 1, porPagina: 10 } });
    const lista = resultado('QA1'); lista.datos.push({ ...lista.datos[0], id: 2, matricula: 'QA2' });
    return Promise.resolve({ data: url === '/alumnos' ? lista : [] });
  });
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>);
  fireEvent.click((await screen.findAllByRole('button', { name: 'Historial y boleta' }))[0]);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver calificaciones' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Historial y boleta' })[1]);
  await screen.findByRole('heading', { name: 'Historial de QA2' });
  await act(async () => { resolver({ data: [{ id: 1, grupoMateria: { grupo: { id: 2 }, materia: { nombre: 'Notas del anterior' } } }] }); });
  expect(screen.queryByText('Notas del anterior')).toBeNull();
  expect(screen.queryByText('Cargando calificaciones…')).toBeNull();
});

it('separa alumnos regulares de egresados al cambiar de sección', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url !== '/alumnos') return { data: [] };
    const params = config?.params as { vista: 'REGULARES' | 'EGRESADOS' };
    return { data: { ...resultado(params.vista === 'EGRESADOS' ? 'EGRESADO-01' : 'ACTIVO-01'), datos: [{
      ...resultado('ACTIVO-01').datos[0],
      matricula: params.vista === 'EGRESADOS' ? 'EGRESADO-01' : 'ACTIVO-01',
      estatus: params.vista === 'EGRESADOS' ? 'EGRESADO' : 'ACTIVO',
    }] } };
  });
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>);
  await screen.findByText('ACTIVO-01');
  fireEvent.click(screen.getByRole('button', { name: 'Alumnos egresados' }));
  await screen.findByText('EGRESADO-01');
  expect(get).toHaveBeenLastCalledWith('/alumnos', { params: { pagina: 1, vista: 'EGRESADOS' } });
  expect(screen.queryByText('ACTIVO-01')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^Alumnos$/ }));
  await screen.findByText('ACTIVO-01');
  expect(get).toHaveBeenLastCalledWith('/alumnos', { params: { pagina: 1, vista: 'REGULARES' } });
});

it('agrupa acciones sensibles sin ocultar la consulta principal del expediente', async () => {
  contexto.gestionar = true;
  vi.spyOn(api, 'get').mockImplementation(async (ruta) => ({ data: ruta === '/alumnos' ? resultado('QA1') : [] }));
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>);
  await screen.findByText('QA1');
  expect(screen.getByRole('button', { name: 'Historial y boleta' })).toBeTruthy();
  expect(screen.getByText('Más acciones')).toBeTruthy();
  fireEvent.click(screen.getByText('Más acciones'));
  expect(screen.getByRole('button', { name: 'Dar de baja' })).toBeTruthy();
});

it('no presenta operaciones administrativas a una cuenta sin autorización', async () => {
  contexto.gestionar = false;
  vi.spyOn(api, 'get').mockImplementation(async ruta => ({ data: ruta === '/alumnos' ? resultado('QA-L') : [] }));
  render(<MemoryRouter><AlumnosPage /></MemoryRouter>);
  await screen.findByText('QA-L');
  expect(screen.queryByText('Más acciones')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Historial y boleta' })).toBeNull();
});


function VistaConsulta() {
  const { search } = useLocation();
  return <><output aria-label="Consulta en URL">{search}</output><ModuloTrabajo titulo="Alumnos" acciones={[{titulo:'Consultar alumnos',detalle:'Listado',vista:'consulta'}]}><AlumnosPage /></ModuloTrabajo></>;
}

it('conserva la sección de egresados en la URL y la recupera al abrir el enlace directo', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url, config) => ({
    data: url === '/alumnos' ? resultado((config?.params as { vista?: string } | undefined)?.vista === 'EGRESADOS' ? 'EGRESADO-01' : 'ACTIVO-01') : [],
  }));
  const vista = render(<MemoryRouter initialEntries={['/alumnos?vista=consulta']}><Routes><Route path="/alumnos" element={<VistaConsulta />} /></Routes></MemoryRouter>);
  await screen.findByText('ACTIVO-01');
  fireEvent.click(screen.getByRole('button', { name: 'Alumnos egresados' }));
  await screen.findByText('EGRESADO-01');
  expect(get).toHaveBeenLastCalledWith('/alumnos', {params:{pagina:1,vista:'EGRESADOS'}});
  const url = screen.getByLabelText('Consulta en URL').textContent;
  expect(url).toContain('expedientes=egresados');
  vista.unmount();
  render(<MemoryRouter initialEntries={['/alumnos'+url]}><Routes><Route path="/alumnos" element={<VistaConsulta />} /></Routes></MemoryRouter>);
  await screen.findByText('EGRESADO-01');
  fireEvent.click(screen.getByRole('button', { name: /^Alumnos$/ }));
  await screen.findByText('ACTIVO-01');
  expect(screen.getByLabelText('Consulta en URL').textContent).not.toContain('expedientes=egresados');
});

it('muestra un error de listado sin dejar expedientes obsoletos y reintenta la misma URL', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => ({ data: url === '/alumnos' ? resultado('INICIAL') : [] }));
  render(<MemoryRouter initialEntries={['/alumnos?vista=consulta']}><Routes><Route path="/alumnos" element={<VistaConsulta />} /></Routes></MemoryRouter>);
  await screen.findByText('INICIAL');
  get.mockRejectedValueOnce(new Error('Sin red'));
  buscar('PRUEBA');
  await screen.findByText('Ocurrió un error inesperado');
  expect(screen.queryByText('INICIAL')).toBeNull();
  get.mockResolvedValueOnce({ data: resultado('RECUPERADO') });
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar consulta' }));
  await screen.findByText('RECUPERADO');
  expect(get).toHaveBeenLastCalledWith('/alumnos', { params: { pagina: 1, buscar: 'PRUEBA', vista: 'REGULARES' } });
  expect(screen.queryByText('Ocurrió un error inesperado')).toBeNull();
});
