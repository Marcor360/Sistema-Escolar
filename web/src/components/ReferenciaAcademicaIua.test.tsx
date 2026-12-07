import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { ReferenciaAcademicaIua } from './ReferenciaAcademicaIua';
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it('consulta programas por lote sin publicar ni cargar datos automáticamente', async () => {
  const lote = 'a'.repeat(64);
  const get = vi.spyOn(api,'get').mockImplementation(async ruta => ({ data: ruta.endsWith('/lotes')
    ? { datos: [{ lote, archivo: 'ejemplo.xlsx' }], total: 1 }
    : { datos: [{ id_carrera: 1, asignatura: 'Materia de prueba', no_rvoe: '123' }], total: 1 } }));
  render(<ReferenciaAcademicaIua volver={() => undefined} />);
  await screen.findByRole('option', { name: /ejemplo.xlsx/ });
  expect(get.mock.calls.some(([ruta]) => ruta.endsWith('/programas'))).toBe(false);
  fireEvent.change(screen.getByLabelText('Lote institucional'), { target: { value: lote } });
  await screen.findByText('Materia de prueba');
  expect(get).toHaveBeenCalledWith('/academico/referencia-iua/programas', { params: { lote, pagina: 1, porPagina: 10 } });
});
