import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { DiagnosticoReferenciaIua } from './DiagnosticoReferenciaIua';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it('solo consulta bajo acción explícita y distingue lo documentado de lo cargado', async () => {
  const lote = 'a'.repeat(64);
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: {
    lote, archivo: 'qa.xlsx', conteos: { carreras: 1, asignaturas: 0, programas: 0, propuestas: 0, publicaciones: 0 },
    referenciaDocumentada: { carreras: 22, asignaturas: 957, programas: 957, propuestas: 3 },
    porPrograma: [], candidatos: [], propuestas: [], faltantesReferencia: [],
  } });
  render(<DiagnosticoReferenciaIua lote={lote} />);
  expect(get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Generar diagnóstico sin cambios' }));
  await screen.findByRole('table', { name: 'Conteos del lote respecto de la referencia documentada' });
  expect(get).toHaveBeenCalledWith('/academico/referencia-iua/diagnostico', { params: { lote } });
  expect(screen.getAllByText('-957')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Descargar informe JSON' })).toBeTruthy();
});
