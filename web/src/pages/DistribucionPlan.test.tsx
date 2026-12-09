import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DistribucionPlan } from './DistribucionPlan';
import { api } from '../api/client';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const ruta = '/academico/catalogos/carreras/7';
const catalogo = [{ id: 1, clave: 'PC', nombre: 'Pensamiento crítico' }, { id: 2, clave: 'INF', nombre: 'Informática' }];
function montar(publicado = true) {
  vi.spyOn(api, 'get').mockImplementation(async url => ({ data:
    url === ruta ? { plantelId: 1, nombre: 'Psicología', versionPlan: '2016' } :
    url === ruta + '/distribucion' ? { plan: null, catalogo: publicado ? catalogo : [], publicado } :
    url === '/academico/materias/listado' ? { datos: catalogo, total: 2 } : { datos: [], total: 0 },
  }));
  const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: { revision: 1 } });
  render(<DistribucionPlan id="7" volver={() => {}} />);
  return patch;
}
async function configurar() {
  fireEvent.change(await screen.findByLabelText('Duración en periodos'), { target: { value: '3' } });
  fireEvent.change(screen.getByLabelText('Periodicidad'), { target: { value: 'CUATRIMESTRAL' } });
  fireEvent.change(screen.getByLabelText('Modalidad'), { target: { value: 'Mixta' } });
  fireEvent.change(screen.getByLabelText('Referencia del programa autorizado'), { target: { value: 'Programa de prueba' } });
}
function asignar(periodo: string) {
  fireEvent.change(screen.getByLabelText('Periodo de destino'), { target: { value: periodo } });
  fireEvent.click(screen.getByRole('button', { name: 'Asignar seleccionadas al periodo' }));
}
it('distribuye materias por cuatrimestre, conserva datos al moverlas y guarda las relaciones', async () => {
  const patch = montar();
  await configurar();
  fireEvent.change(screen.getByLabelText('Buscar materias pendientes'), { target: { value: 'Pensamiento' } });
  fireEvent.click(screen.getByRole('button', { name: 'Seleccionar pendientes visibles' }));
  asignar('1');
  fireEvent.change(screen.getByLabelText('creditos de Pensamiento crítico'), { target: { value: '6' } });
  fireEvent.change(screen.getByLabelText('horas de Pensamiento crítico'), { target: { value: '48' } });
  fireEvent.change(screen.getByLabelText('Buscar materias pendientes'), { target: { value: '' } });
  fireEvent.click(screen.getByLabelText('Seleccionar Informática'));
  asignar('2');
  fireEvent.change(screen.getByLabelText('creditos de Informática'), { target: { value: '4' } });
  fireEvent.change(screen.getByLabelText('horas de Informática'), { target: { value: '32' } });
  fireEvent.click(screen.getByLabelText('Seleccionar Pensamiento crítico'));
  asignar('3');
  const grupo = screen.getByText('Cuatrimestre 3 · 1 materia').closest('tbody')!;
  expect(within(grupo).getByText('PC · Pensamiento crítico')).toBeTruthy();
  expect((screen.getByLabelText('creditos de Pensamiento crítico') as HTMLInputElement).value).toBe('6');
  fireEvent.submit(screen.getByLabelText('Duración en periodos').closest('form')!);
  await waitFor(() => expect(patch).toHaveBeenCalledWith(ruta + '/distribucion', expect.objectContaining({
    periodicidad: 'CUATRIMESTRAL', duracion: 3,
    materias: expect.arrayContaining([
      expect.objectContaining({ materiaId: 1, periodo: 3, creditos: 6, horas: 48 }),
      expect.objectContaining({ materiaId: 2, periodo: 2, creditos: 4, horas: 32 }),
    ]),
  })));
});
it('reutiliza una materia del catálogo general sin tener que marcarla de nuevo', async () => {
  montar(false);
  await configurar();
  await screen.findByRole('option', { name: 'PC · Pensamiento crítico' });
  fireEvent.change(screen.getByLabelText('Agregar materia', { selector: 'select' }), { target: { value: '1' } });
  asignar('1');
  expect(screen.getByText('Cuatrimestre 1 · 1 materia')).toBeTruthy();
});
it('no guarda una malla oficial incompleta', async () => {
  const patch = montar();
  await configurar();
  fireEvent.click(screen.getByLabelText('Seleccionar Pensamiento crítico'));
  asignar('1');
  fireEvent.submit(screen.getByLabelText('Duración en periodos').closest('form')!);
  expect(await screen.findByText('Distribuye todas las materias de la malla publicada antes de guardar.')).toBeTruthy();
  expect(patch).not.toHaveBeenCalled();
});
